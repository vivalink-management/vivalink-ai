#!/usr/bin/env node
/* Begrenzter Korrekturkreislauf ohne Claude (ab 2.48) – läuft im geschützten Ablauf .github/workflows/ki-korrektur.yml.

   Ablauf je Störung (nur technische Angaben):
   1. Analyse ohne KI (scripts/ki-analyse.mjs): betroffene Dateien, Abhängigkeiten, geschwärzte Ausschnitte, Tests.
   2. Der eigene KI-Worker (Workers AI, kostenloses Kontingent) bekommt NUR diese Ausschnitte und schlägt Ursache und
      Korrektur (unified diff, mit Regressionstest) vor.
   3. Der Vorschlag wird geprüft (Umfang, gesperrte Bereiche, verbotene Inhalte; scripts/ki-korrektur.mjs) und in einem
      ISOLIERTEN Arbeitsverzeichnis (git worktree, Zweig ki/korrektur-<id>) angewendet; Syntax-, Datenschutz- und
      ausgewählte Tests laufen.
   4. Scheitert er, bekommt die KI die (geschwärzte) Testausgabe und darf GENAU EINMAL überarbeiten.
   5. Erfolg → Commit auf dem Zweig (nicht übertragen; das macht der Ablauf als Entwurfs-Pull-Request).
   Harte Grenzen (GRENZEN): Versuche, KI-Aufrufe, Laufzeit, Testzeit, Läufe je Tag. Keine Schleife ohne Ende.

   NIE: auf main schreiben, zusammenführen, genehmigen, veröffentlichen, Abläufe/Regeln/Berechtigungen ändern.

   Ab 2.48 (Sicherheitsprüfung vor der Aktivierung) läuft der Kreislauf im Ablauf SCHRITTWEISE in getrennten Aufträgen:
     vorschlagen  – Analyse, KI-Aufruf (mit OIDC-Nachweis), Prüfung des Vorschlags, git apply --check. Führt KEINEN
                    vorgeschlagenen Code aus.
     testen       – Vorschlag anwenden und testen. Läuft in einem Auftrag OHNE Rechte (permissions: {}), ohne Nachweis,
                    ohne Token, als eigener Benutzer ohne sudo und ohne Netz nach außen. Sein Ergebnis gilt als
                    UNGEPRÜFT: es entscheidet nur, ob der (vertrauenswürdige) Vorschlag weitergegeben wird.
     abschluss    – letztes Testergebnis auswerten, Bericht (mit dem Diff aus dem Vorschlagsauftrag) erzeugen.
   Der Zustand wandert als JSON zwischen den Aufträgen. reparieren() führt dieselben Schritte lokal hintereinander aus.

   Aufruf:
     node scripts/ki-reparatur.mjs --stoerung <datei.json> --bericht <bericht.json> [--probe]   (lokal, alles in einem)
       --probe   nur Analyse (kein KI-Aufruf, kein Zweig) – zeigt, was an den KI-Worker ginge
     node scripts/ki-reparatur.mjs vorschlagen (--stoerung <s.json> | --zustand <z.json> [--test <t.json>]) --aus <z.json>
     node scripts/ki-reparatur.mjs testen --zustand <z.json> --aus <t.json>
     node scripts/ki-reparatur.mjs abschluss --zustand <z.json> [--test <t.json>] --aus <bericht.json>
   KI-Zugang: KI_URL (https://vivalink-ki…/v1/ki/code) und ein kurzlebiger GitHub-OIDC-Nachweis (per Aufruf aus ACTIONS_ID_TOKEN_REQUEST_URL) – kein Schlüssel.
*/
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync, existsSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { befundeZuAblehnung, testBezeichnerPruefen } from "./ki-verankerung.mjs";
import { testUmfangPruefen, testFehlerDeuten } from "./ki-testumfang.mjs";
import { createHash } from "node:crypto";
import { diagnoseBuch, diagnoseEintragen, diagnoseErgebnis, abweichungPruefen } from "./ki-diagnosebuch.mjs";
import { folgeaenderungen, staende } from "./ki-folgen.mjs";
import { eintraegeFehlen, dateienLesen } from "./ki-vorlage.mjs";
import { komponentenKarte, eindeutigeAnalyse, analysieren, kiAnfrage, kiAnalyseAnfrage, kiAnalyseLesen, kiAntwortLesen, kiGezieltAnfrage, kiGezieltLesen, nachfordern, ausschnitteMitNachforderung, dateiUebersicht, risikoBewerten, schwaerzen } from "./ki-analyse.mjs";
import { diagnose, diagnoseText, neueTestTitel, protokollSicher, VERFAHREN } from "./ki-antwort.mjs";
import { anwendenIn, vorschlagEinspielen, sh, abnahmeGueltig, vorschlagLesen } from "./ki-korrektur.mjs";
import { testDateienPruefen, diagnoseFuer, bezugPruefen, geaenderteFunktionen } from "./ki-testpruefung.mjs";
import { erfahrungLaden } from "./ki-erfahrung.mjs";

/* ab 2.53: Abnahmetests einer Übung (Feld „abnahme“ in scripts/ki-uebung/<name>.json). Nur der vertrauenswürdige
   Vorschlagsschritt liest sie; sie gelangen nie in eine KI-Anfrage. */
export function abnahmeLaden(name, { dir = new URL("./ki-uebung/", import.meta.url).pathname } = {}) {
  if (!/^(fehler|verbesserung)-[0-9]{1,2}$/.test(String(name || ""))) return [];
  try {
    return abnahmeGueltig(JSON.parse(readFileSync(join(dir, name + ".json"), "utf8")).abnahme);
  } catch {
    return [];
  }
}
const ABNAHME_SCHRITT = /^Fachliche Ergebnisprüfung/;
/* Vorabprüfung der Abnahmekriterien (Abnahmetest muss ohne Änderung fachlich scheitern): Verbesserungen und
   Entwicklungsaufträge mit Abnahmefällen (ab 2.56) */
export const vorabNoetig = (Z) => !!(Z && ((Z.stoerung && Z.stoerung.art === "verbesserung") || abnahmeGueltig(Z.abnahme).some((x) => x.faelle)));
// ab 2.54: bei einer Codeänderung Pflicht im Testergebnis (vom vertrauenswürdigen Auftrag verlangt, nicht vom Testauftrag)
const PFLICHT_CODE = [
  [/^Neue Tests geprüft/, "Prüfung der neuen Tests"],
  [/^Gegentest/, "Gegentest"],
  [/^Neue Regressionstests bestehen mit Korrektur/, "Regressionstest mit Korrektur"],
];

export const GRENZEN = Object.freeze({
  versuche: 2, // erster Vorschlag + genau eine fachliche Überarbeitung (nach einem Testergebnis)
  // ab 2.49: höchstens 3 KI-Aufrufe je Lauf. Der dritte ist nur für eine Formatwiederholung da (Antwort unlesbar,
  // abgeschnitten oder Suchtext passte nicht) – nie für eine dritte fachliche Überarbeitung. Tagesgrenzen im KI-Worker
  // (6 Aufrufe, 2.400 Neurons) bleiben unverändert verbindlich.
  kiAufrufe: 3,
  laufzeitMs: 25 * 60e3, // gesamter Kreislauf lokal (reparieren)
  ablaufMs: 80 * 60e3, // schrittweise im Ablauf (inkl. Einrichtung der isolierten Testaufträge)
  testZeitMs: 10 * 60e3, // je Testlauf
  kiZeitMs: 120e3, // je KI-Anfrage
  knappZeichen: 6000, // ab 2.66: Codeausschnitte im knappen Versuch nach einer leeren Antwort
  laeufeJeTag: 3, // geprüft im Ablauf (GitHub-API) und im KI-Worker (Tagesgrenze)
  mindestWahrscheinlichkeit: 0.3, // darunter wird kein Zweig angelegt – Ergebnis „unsicher“ an den Gründer
});

/* KI-Worker-Aufruf mit kurzlebigem OIDC-Nachweis (kein dauerhafter Schlüssel) */
/* GitHub-OIDC-Nachweis im Ablauf holen (nur mit „permissions: id-token: write“ vorhanden). Der Nachweis wird nie
   ausgegeben oder gespeichert; er gilt wenige Minuten und beim KI-Worker bzw. Agenten nur einmal. */
export function githubOidc(aud, { env = process.env, fetchFn = fetch } = {}) {
  return async () => {
    const u = env.ACTIONS_ID_TOKEN_REQUEST_URL,
      t = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
    if (!u || !t) return null;
    const r = await fetchFn(u + (u.includes("?") ? "&" : "?") + "audience=" + encodeURIComponent(aud), { headers: { authorization: "Bearer " + t, accept: "application/json" } });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j.value === "string" ? j.value : null;
  };
}

/* ab 2.66: leere Antwort mit (nahezu) ausgeschöpfter Ausgabegrenze – typisch für Modelle mit Denkphase (gpt-oss) */
export function leerAntwort(k) {
  if (!k || !k.ok || String(k.text || "").trim()) return false;
  return k.abbruch === "laenge" || (Number.isFinite(k.tokenAus) && Number.isFinite(k.maxToken) && k.tokenAus >= k.maxToken - 2);
}
/* ab 2.66: Fingerabdruck einer Anfrage (Nachrichten + Bedingungen) – nur zum Vergleich, nichts wird gespeichert außer dem Hash */
export function anfrageFingerabdruck(nachricht, opt = {}) {
  return createHash("sha256").update(JSON.stringify([nachricht, opt && opt.aufwand ? opt.aufwand : null, opt && opt.modell ? opt.modell : null])).digest("hex").slice(0, 16);
}
/* ab 2.66: Ausschnitte für den knappen Versuch: zuerst die Datei der Analyse, dann der Rest, bis maxZeichen */
export function ausschnitteKuerzen(aus, datei, maxZeichen) {
  const T = ((aus && aus.teile) || []).filter((t) => t && t.text);
  const sort = [...T.filter((t) => datei && t.datei === datei), ...T.filter((t) => !datei || t.datei !== datei)];
  const teile = [];
  let n = 0;
  for (const t of sort) {
    if (teile.length && n + t.text.length > maxZeichen) continue;
    teile.push(t);
    n += t.text.length;
  }
  return { ...aus, teile };
}

/* oidc: async () → frischer GitHub-OIDC-Nachweis. Jeder Nachweis gilt beim KI-Worker nur EINMAL – daher je Aufruf neu. */
export function kiCodeClient({ url, oidc, fetchFn = fetch, zeitMs = GRENZEN.kiZeitMs, modell = null, uhr = () => Date.now() }) {
  // ab 2.66: je Aufruf optional { aufwand: "niedrig", modell } – ältere KI-Worker ignorieren „aufwand“ (unbekanntes Feld)
  return async (messages, opt = {}) => {
    const t0 = uhr();
    const mod = (opt && opt.modell) || modell;
    const aufwand = opt && opt.aufwand === "niedrig" ? "niedrig" : null;
    let tok = null;
    try {
      tok = typeof oidc === "function" ? await oidc() : null;
    } catch {
      tok = null;
    }
    if (!tok || typeof tok !== "string") return { ok: false, fehler: "kein GitHub-Nachweis erhältlich" };
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), zeitMs);
    try {
      const r = await fetchFn(url, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + tok }, body: JSON.stringify({ zweck: "code", messages, ...(mod ? { modell: mod } : {}), ...(aufwand ? { aufwand } : {}) }), signal: ctl.signal });
      const tx = await r.text();
      let j = null;
      try {
        j = JSON.parse(tx);
      } catch {
        j = null;
      }
      const dauerMs = uhr() - t0;
      if (!r.ok) return { ok: false, status: r.status, fehler: "KI-Worker " + r.status + (j && j.error ? " (" + String(j.error).slice(0, 80) + ")" : ""), dauerMs, modell: (j && j.model) || mod || null };
      const u = (j && j.usage) || {};
      const zahl = (v) => (Number.isFinite(v) ? v : null);
      // ab KI-Worker 1.4.0: Token, Abbruchgrund und Grenze; ältere Fassungen liefern nur Neurons (Rest bleibt „unbekannt“)
      return { ok: true, text: String((j && j.text) || ""), neurons: zahl(u.neurons), modell: (j && j.model) || null, tokenEin: zahl(u.eingabe), tokenAus: zahl(u.ausgabe), maxToken: zahl(u.grenze), denken: zahl(u.denken), aufwand: (j && typeof j.aufwand === "string" && j.aufwand) || null, abbruch: (j && typeof j.abbruch === "string" && j.abbruch) || "unbekannt", dauerMs };
    } catch (e) {
      return { ok: false, fehler: "KI-Worker nicht erreichbar (" + String((e && e.name) || e).slice(0, 40) + ")" };
    } finally {
      clearTimeout(t);
    }
  };
}

function arbeitsverzeichnis(root, zweig) {
  const dir = mkdtempSync(join(tmpdir(), "ki-korrektur-"));
  rmSync(dir, { recursive: true, force: true });
  const r = sh("git", ["worktree", "add", "-b", zweig, dir, "HEAD"], { cwd: root });
  if (!r.ok) return { ok: false, fehler: r.out };
  if (existsSync(join(root, "node_modules")) && !existsSync(join(dir, "node_modules"))) symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
  return { ok: true, dir };
}
function zuruecksetzen(dir) {
  sh("git", ["checkout", "--", "."], { cwd: dir });
  sh("git", ["clean", "-fdq", "-e", "node_modules"], { cwd: dir });
}
export function aufraeumen(root, dir, zweig, { zweigBehalten = false } = {}) {
  if (dir) sh("git", ["worktree", "remove", "--force", dir], { cwd: root });
  if (zweig && !zweigBehalten) sh("git", ["branch", "-D", zweig], { cwd: root });
}

/* ---------- Schrittweiser Kreislauf (Zustand als JSON zwischen getrennten Aufträgen) ---------- */
const kurz = (v, n) => String(v == null ? "" : v).slice(0, n);
function analyseKurz(a) {
  return { karte: a.karte, kandidaten: a.kandidaten, abhaengigkeiten: a.abhaengigkeiten, tests: a.tests, ausschnitte: { zeichen: a.ausschnitte.zeichen, zusatz: a.ausschnitte.zusatz || 0, geschwaerzt: a.geschwaerzt, teile: a.ausschnitte.teile.map((t) => ({ datei: t.datei, von: t.von, bis: t.bis, zeichen: t.text.length })) } };
}

/* Testergebnis aus dem isolierten Auftrag: UNGEPRÜFTE Eingabe (dort lief vorgeschlagener Code). Nur bekannte Felder,
   begrenzte Längen; ein fehlendes oder kaputtes Ergebnis zählt als „nicht ausgeführt“, nie als bestanden. */
export function testErgebnisLesen(o) {
  if (!o || typeof o !== "object") return { ok: false, fehlt: true, schritte: [], tests: [], ausgabe: "" };
  const schritte = (Array.isArray(o.schritte) ? o.schritte : []).slice(0, 16).map((x) => [kurz(Array.isArray(x) ? x[0] : "", 160), !!(Array.isArray(x) && x[1] === true), kurz(Array.isArray(x) ? x[2] : "", 400)]);
  const tests = (Array.isArray(o.tests) ? o.tests : []).slice(0, 5).map((t) => ({ tests: (Array.isArray(t && t.tests) ? t.tests : []).slice(0, 5).map((x) => kurz(x, 120)), ok: !!(t && t.ok === true), zahlen: kurz(t && t.zahlen, 200), ...(t && t.portBelegt === true ? { portBelegt: true } : {}) }));
  const ok = o.ok === true && schritte.length > 0 && schritte.every((x) => x[1]);
  return { nr: Number.isInteger(o.nr) ? o.nr : null, ok, schritte, tests, ausgabe: kurz(o.ausgabe, 6000) };
}

/* Testergebnis in den Zustand übernehmen (vertrauenswürdiger Auftrag). */
export function testAuswerten(Z, test) {
  if (Z.ende || !Z.offen) return Z;
  const o = Z.offen;
  const t = testErgebnisLesen(test);
  // Übung mit Abnahmetest: ohne bestandene fachliche Ergebnisprüfung gilt kein Testergebnis als Erfolg
  if (t.ok && (Z.abnahme || []).length && !t.schritte.some((x) => ABNAHME_SCHRITT.test(x[0]) && x[1])) {
    t.ok = false;
    t.schritte.push(["Fachliche Ergebnisprüfung (Abnahmetest der Übung) fehlt im Testergebnis", false, ""]);
  }
  // ab 2.55: Verbesserung ohne bestandene Vorab-Prüfung der Abnahmekriterien gilt nie als Erfolg
  if (t.ok && vorabNoetig(Z) && !t.schritte.some((x) => /^Abnahmekriterien vorab/.test(x[0]) && x[1])) {
    t.ok = false;
    t.schritte.push(["Vorab-Prüfung der Abnahmekriterien fehlt im Testergebnis", false, ""]);
  }
  // ab 2.54: Codeänderung ohne bestandene Testprüfung, Gegentest oder Regressionstest mit Korrektur gilt nie als Erfolg
  const code = typeof o.diff === "string" && vorschlagLesen(o.diff).some((d) => /^(js|server|css)\//.test(d.datei));
  if (t.ok && code)
    for (const [re, was] of PFLICHT_CODE)
      if (!t.schritte.some((x) => re.test(x[0]) && x[1])) {
        t.ok = false;
        t.schritte.push([was + " fehlt im Testergebnis", false, ""]);
      }
  // ab 2.54: mit Einzelheiten des Schritts (Zahlen, Titel fehlgeschlagener Tests) – vorher nur der Schrittname
  const rotS = t.ok ? null : t.schritte.find((x) => !x[1]) || ["unbekannt", false, ""];
  const grund = t.fehlt ? "Testauftrag ohne Ergebnis" : t.ok ? null : rotS[0] + (rotS[2] ? ": " + String(rotS[2]).slice(0, 300) : "");
  Z.versuche.push({ nr: o.nr, ok: t.ok, klasse: t.ok ? null : t.fehlt || t.tests.some((x) => x.portBelegt) ? "modell" : "fachlich", ursache: o.ursache, wahrscheinlichkeit: o.wahrscheinlichkeit, schritte: t.schritte, tests: t.tests, risiko: o.risiko, grund, fp: vorschlagFingerabdruck(o.diff) });
  Z.offen = null;
  if (t.ok) diagnoseErgebnis(Z, "alle Prüfungen bestanden");
  if (t.ok) {
    Z.erfolg = o;
    Z.ende = "korrektur_bereit";
  } else if (t.fehlt || t.tests.some((x) => x.portBelegt)) {
    // Tests konnten gar nicht laufen: kein Urteil über den Vorschlag, keine weiteren KI-Aufrufe
    Z.testsNichtAusfuehrbar = true;
    Z.ende = "tests_nicht_ausfuehrbar";
  } else {
    const f = t.schritte.find((x) => !x[1]) || ["unbekannt", false, ""];
    // ab 2.54: nachvollziehbare Diagnose (Kategorie + allgemeiner Hinweis) für die gezielte Überarbeitung
    const dg = diagnoseFuer(f);
    Z.versuche[Z.versuche.length - 1].kategorie = dg.kategorie;
    Z.vorher = { klasse: "fachlich", kategorie: dg.kategorie, hinweis: dg.hinweis, grund: f.slice(0, 3).join(": "), ausgabe: t.ausgabe };
    // ab 2.61: Test fehlerhaft oder Korrektur fehlerhaft? Scheitert der EIGENE neue Test aus technischem Grund (nicht
    // definierter Name, Import, Syntax, TypeError), hat er die Programmänderung gar nicht beurteilt. Dann wird die
    // Programmänderung unverändert mitgegeben und nur der Test soll repariert werden. Ein fachliches Scheitern (Erwartung)
    // lässt beide Möglichkeiten offen und wird so benannt. Grundlage ist nur die Ausgabe der eigenen Tests.
    const eigene = (o.regression || []).map((x) => x.datei);
    const tf = /^(Gegentest|Neue Regressionstests)/.test(f[0]) ? testFehlerDeuten(t.ausgabe, eigene) : null;
    if (tf && tf.technisch) {
      Z.programmAenderung = programmTeil(o.diff);
      const was = tf.ref.length ? "nicht definierte Namen im Test: " + tf.ref.join(", ") : tf.importF ? "Import im Test" : tf.syntax ? "Syntaxfehler" : "TypeError im Test (" + tf.typ.join("; ").slice(0, 160) + ")";
      Object.assign(Z.vorher, { klasse: "testdatei", testFehler: true, kategorie: "test_fehlerhaft", hinweis: "Dein eigener Test ist fehlerhaft (" + was + ") und hat die Programmänderung nicht beurteilt. Behalte die Programmänderung bei, wenn deine Analyse sie stützt, und repariere nur den Test: jede Hilfe in der eigenen Datei definieren oder importieren, App-Funktionen nur in page.evaluate." });
      Z.versuche[Z.versuche.length - 1].kategorie = "test_fehlerhaft";
    }
    // widerlegt nur durch fachliches Scheitern, nie durch einen fehlerhaften eigenen Test
    diagnoseErgebnis(Z, (tf && tf.technisch ? "eigener Test fehlerhaft: " : "gescheitert: ") + f[0], { widerlegt: !(tf && tf.technisch) && !/^(Neue Tests geprüft|Gegentest)/.test(f[0]) });
    if (tf && !tf.technisch && /^Neue Regressionstests/.test(f[0])) Z.vorher.hinweis = (Z.vorher.hinweis || "") + " Der Test scheitert fachlich auch mit der Änderung: entweder prüft der Test etwas anderes als gefordert oder die Änderung ist unvollständig – beides anhand der Anforderung prüfen.";
  }
  return Z;
}

/* Programmteil eines Vorschlags (ohne Testdateien) – wird nach einem reinen Testfehler unverändert wieder mitgegeben */
/* ab 2.65: Fingerabdruck eines Vorschlags – nur geänderte Zeilen aller Dateien, Leerraum vereinheitlicht (Einrückung und
   Kopfzeilen ändern nichts am Ansatz); null ohne Änderungszeilen */
export function vorschlagFingerabdruck(diff) {
  const Z = String(diff || "")
    .split("\n")
    .filter((z) => /^[+-](?![+-]{2} )/.test(z))
    .map((z) => z[0] + z.slice(1).replace(/\s+/g, " ").trim())
    .filter((z) => z.length > 1);
  return Z.length ? createHash("sha256").update(Z.join("\n")).digest("hex").slice(0, 16) : null;
}
export function programmTeil(diff) {
  const out = [];
  let an = false;
  for (const z of String(diff || "").split("\n")) {
    if (z.startsWith("--- ")) an = true;
    const m = /^\+\+\+ (?:b\/)?(.+)$/.exec(z);
    if (m) an = !/^tests\//.test(m[1].trim());
    if (z.startsWith("--- ")) continue;
    if (an) out.push(z);
  }
  return out.join("\n").slice(0, 4000);
}

/* Vorschlagsschritt: führt NIE vorgeschlagenen Code aus (nur KI-Aufruf, Textprüfung, git apply --check). */
export async function vorschlagen({ root, stoerung = null, zustand = null, test, ki, uhr = () => Date.now(), grenzen = GRENZEN, zeitGrenze = grenzen.laufzeitMs, auszugErlaubt = false, verfahren = "bloecke", abnahme = [], ersatzModell = null }) {
  let Z = zustand ? JSON.parse(JSON.stringify(zustand)) : null;
  let a;
  if (!Z) {
    // auszugErlaubt: nur bei einer Übung (alle Eingaben stammen aus dem öffentlichen Repository) – vom vertrauenswürdigen
    // Ablauf gesetzt, wandert im Zustand mit; ein Testergebnis kann es nicht verändern.
    // ab 2.51: Verfahren wandert im Zustand mit (vom vertrauenswürdigen Ablauf gesetzt; nur bekannte Werte)
    Z = { version: 3, start: uhr(), stoerung: null, versuche: [], kiAufrufe: 0, neurons: 0, vorher: null, offen: null, ende: null, diagnose: [], auszugErlaubt: !!auszugErlaubt, verfahren: VERFAHREN.includes(verfahren) ? verfahren : "bloecke", abnahme: abnahmeGueltig(abnahme) };
    a = analysieren(root, stoerung);
    if (!a.stoerung) return Object.assign(Z, { ende: "ungueltig", fehler: a.fehler });
    Z.stoerung = a.stoerung;
    Z.analyse = analyseKurz(a);
    if (!a.ok) return Object.assign(Z, { ende: "keine_kandidaten", fehler: a.fehler });
  } else {
    if (Z.ende) return Z;
    Z.diagnose = Z.diagnose || [];
    if (Z.offen) testAuswerten(Z, test);
    if (Z.ende) return Z;
    a = analysieren(root, Z.stoerung); // gleiche Fassung (main) → gleiche Analyse
    if (!a.ok) return Object.assign(Z, { ende: "keine_kandidaten", fehler: a.fehler });
  }
  let erlaubt = a.kandidaten.map((k) => k.datei);
  // fachliche Versuche = Vorschläge, die bis zum Test kamen (bzw. als fachlich gescheitert gelten)
  const fachlich = () => Z.versuche.filter((v) => v.klasse === "fachlich" || v.ok).length;
  while (fachlich() < grenzen.versuche && Z.versuche.length < grenzen.kiAufrufe) {
    const nr = Z.versuche.length + 1;
    if (uhr() - Z.start > zeitGrenze) {
      Z.versuche.push({ nr, ok: false, klasse: "modell", grund: "Laufzeitgrenze erreicht" });
      break;
    }
    if (Z.kiAufrufe >= grenzen.kiAufrufe) break;
    // eine Formatwiederholung nur, wenn noch kein fachlicher Versuch die Überarbeitung verbraucht hat
    // ab 2.65: auch nach Zurückweisungen ohne Testlauf („folgen“ seit 2.64, „wiederholung“) – sonst bekäme die KI nach
    // einer mechanischen Zurückweisung keine Überarbeitung mit Testergebnis (Fehler in 2.64, beim Ausbau gefunden)
    // ab 2.66: auch nach einer leeren Antwort (Denkphase) – dann aber nur unter geänderten Bedingungen (siehe „knapp“)
    if (nr === grenzen.kiAufrufe && !Z.versuche.some((v) => ["format", "abgeschnitten", "kontext", "testdatei", "abweichung", "folgen", "wiederholung"].includes(v.klasse) || v.kategorie === "denkbudget")) break;
    const verfRoh = VERFAHREN.includes(Z.verfahren) ? Z.verfahren : "bloecke";
    // ab 2.63: „sparsam“ = „gezielt“; bei eindeutiger fester Analyse entfällt der KI-Analyseschritt (kein KI-Aufruf)
    const verf = verfRoh === "sparsam" ? "gezielt" : verfRoh;
    if (verfRoh === "sparsam" && !Z.analyseKi) {
      const ea = eindeutigeAnalyse(a);
      if (ea) {
        const nf = nachfordern(root, ea, { karte: a._karte });
        Z.analyseKi = { ok: true, verfahren: "gezielt", werkzeug: true, datei: ea.datei, funktion: ea.funktion, funktionen: ea.funktionen, suche: [], ursache: "", grund: ea.grund, nachgefordert: nf.teile.map((t) => ({ datei: t.datei, von: t.von, bis: t.bis, grund: t.nachgefordert })), nutzer: nf.nutzer, zeichen: nf.zeichen };
        Z.diagnose.push({ stufe: "analyse", versuch: 0, validierung: "Werkzeug (kein KI-Aufruf)", grund: ea.grund });
        Z.gespart = (Z.gespart || 0) + 1;
      }
    }
    // ab 2.51: zweistufig – zuerst eine reine Analyse (Datei, Funktion, Ursache; kein Code). Sie zählt als KI-Aufruf,
    // aber nicht als fachlicher Versuch. Scheitert sie, folgt die Korrektur mit den gewöhnlichen Ausschnitten.
    if (verf === "zweistufig" && !Z.analyseKi) {
      Z.kiAufrufe++;
      const k0 = await ki(kiAnalyseAnfrage(a.stoerung, a.kandidaten, a.ausschnitte));
      if (k0 && k0.neurons) Z.neurons += k0.neurons;
      if (!k0 || !k0.ok) {
        Z.diagnose.push(diagnose({ text: "", ki: k0 || {}, versuch: 0 }));
        Z.versuche.push({ nr, ok: false, klasse: k0 && k0.status === 429 ? "kontingent" : "modell", grund: "Analyse: " + ((k0 && k0.fehler) || "keine Antwort") });
        break;
      }
      const an = kiAnalyseLesen(k0.text, { erlaubteDateien: erlaubt, root });
      Z.diagnose.push({ ...diagnose({ text: k0.text, zerlegung: an.zerlegung, ki: k0, versuch: 0, auszugErlaubt: Z.auszugErlaubt, schwaerzen }), stufe: "analyse", validierung: an.ok ? "gültig" : "abgelehnt", fehler: an.ok ? [] : an.fehler });
      Z.analyseKi = an.ok ? { ok: true, datei: an.datei, funktion: an.funktion, ursache: kurz(an.ursache, 300), fokus: an.fokus } : { ok: false, fehler: an.fehler };
      if (an.ok) diagnoseEintragen(Z, { stufe: "analyse", datei: an.datei, funktion: an.funktion, ursache: an.ursache, wahrscheinlichkeit: an.wahrscheinlichkeit });
      continue;
    }
    // ab 2.57: gezielt – Schritt 1 = Analyse mit Dateiübersicht und Suchbegriffen (zählt als KI-Aufruf, nicht als
    // fachlicher Versuch); das Werkzeug holt begrenzte Fundstellen nur aus freigegebenem Programmcode. Im Zustand stehen
    // nur die Begriffe – die Fundstellen werden in jedem Schritt aus demselben Stand neu bestimmt.
    if (verf === "gezielt" && !Z.analyseKi) {
      Z.kiAufrufe++;
      const k0 = await ki(kiGezieltAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, dateiUebersicht(root, a._karte), a._karte));
      if (k0 && k0.neurons) Z.neurons += k0.neurons;
      if (!k0 || !k0.ok) {
        Z.diagnose.push(diagnose({ text: "", ki: k0 || {}, versuch: 0 }));
        Z.versuche.push({ nr, ok: false, klasse: k0 && k0.status === 429 ? "kontingent" : "modell", grund: "Analyse: " + ((k0 && k0.fehler) || "keine Antwort") });
        break;
      }
      const an = kiGezieltLesen(k0.text, { root, karte: a._karte });
      Z.diagnose.push({ ...diagnose({ text: k0.text, zerlegung: an.zerlegung, ki: k0, versuch: 0, auszugErlaubt: Z.auszugErlaubt, schwaerzen }), stufe: "analyse", validierung: an.ok ? "gültig" : "abgelehnt", fehler: an.ok ? [] : an.fehler });
      if (an.ok) {
        const nf = nachfordern(root, an, { karte: a._karte });
        Z.analyseKi = { ok: true, verfahren: "gezielt", datei: an.datei, funktion: an.funktion, funktionen: an.funktionen || [], suche: an.suche, ursache: kurz(an.ursache, 300), nachgefordert: nf.teile.map((t) => ({ datei: t.datei, von: t.von, bis: t.bis, grund: t.nachgefordert })), nutzer: nf.nutzer, zeichen: nf.zeichen };
        diagnoseEintragen(Z, { stufe: "analyse", datei: an.datei, funktion: an.funktion, ursache: an.ursache, wahrscheinlichkeit: an.wahrscheinlichkeit });
        if (an.befunde && an.befunde.length) Z.befunde = [...(Z.befunde || []), ...an.befunde].slice(-6);
      } else Z.analyseKi = { ok: false, verfahren: "gezielt", fehler: an.fehler };
      continue;
    }
    let ausK = a.ausschnitte;
    if (verf === "gezielt" && Z.analyseKi && Z.analyseKi.ok) {
      const nf = nachfordern(root, Z.analyseKi, { karte: a._karte });
      ausK = ausschnitteMitNachforderung(a.ausschnitte, nf);
      erlaubt = [...new Set([...erlaubt, ...nf.dateien])];
    }
    // ab 2.64: Aufrufstellen aus der Folgeänderungsprüfung des vorigen Versuchs (je ±6 Zeilen) in den Kontext
    if (Z.folgeStellen && Z.folgeStellen.length) {
      const fs = folgeAusschnitte(root, Z.folgeStellen, a._karte);
      if (fs.teile.length) {
        ausK = ausschnitteMitNachforderung(ausK, fs);
        erlaubt = [...new Set([...erlaubt, ...fs.dateien])];
      }
    }
    // ab 2.66 (Blindtest fehler-15): nach einer LEEREN Antwort, deren Ausgabegrenze vollständig verbraucht wurde (Denkphase),
    // nie unter gleichen Bedingungen wiederholen: kürzerer Kontext (nur die Dateien der Analyse, begrenzte Zeichen), ohne
    // Testmuster/Erfahrungsliste/Diagnosebuch, Bitte um direkte Antwort und – wo der KI-Worker es kann – geringer Denkaufwand.
    const knapp = !!Z.knapp;
    if (knapp) ausK = ausschnitteKuerzen(ausK, Z.analyseKi && Z.analyseKi.ok ? Z.analyseKi.datei : null, GRENZEN.knappZeichen);
    const fokus = verf === "zweistufig" && Z.analyseKi && Z.analyseKi.ok ? Z.analyseKi.fokus : null;
    // ab 2.54: allgemeines Erfahrungswissen aus früheren Läufen (nie Lösungen einzelner Übungen; scripts/ki-erfahrung.mjs)
    // ab 2.61: Diagnosebuch (frühere Diagnosen mit Ergebnis) und – nach einem Testfehler – die beibehaltene Programmänderung
    const nachricht = kiAnfrage(a.stoerung, a.kandidaten, ausK, a.tests, Z.vorher, knapp ? null : a.muster, { verfahren: verf === "gezielt" ? "bloecke" : verf, fokus, erfahrung: knapp ? [] : erfahrungLaden().regeln, regeln: knapp ? "" : a.testRegeln, befunde: knapp ? [] : Z.befunde || [], diagnosen: knapp ? [] : diagnoseBuch(Z), programmAenderung: Z.vorher && Z.vorher.testFehler ? Z.programmAenderung : null });
    const kiOpt = knapp ? { aufwand: "niedrig", ...(ersatzModell && Z.knapp >= 2 ? { modell: ersatzModell } : {}) } : {};
    // ab 2.66: dieselbe Anfrage (Inhalt + Bedingungen), die schon eine leere Antwort brachte, wird nicht erneut gesendet
    const afp = anfrageFingerabdruck(nachricht, kiOpt);
    if ((Z.leereAnfragen || []).includes(afp)) {
      Z.versuche.push({ nr, ok: false, klasse: "modell", kategorie: "wiederholung_anfrage", grund: "identische Anfrage brachte schon eine leere Antwort – nicht erneut gesendet" });
      break;
    }
    // letzte Prüfung direkt vor dem Senden: darf nichts Vertrauliches mehr enthalten (alles ist bereits geschwärzt)
    const rest = nachricht.reduce((n, m) => n + schwaerzen(m.content).geschwaerzt, 0);
    if (rest) {
      Z.versuche.push({ nr, ok: false, klasse: "sicherheit", grund: "Ausgangsprüfung: " + rest + " vertrauliche Stelle(n) – nichts gesendet" });
      break;
    }
    const eingabeZeichen = nachricht.reduce((n, m) => n + m.content.length, 0);
    Z.kiAufrufe++;
    const k = await ki(nachricht, kiOpt);
    if (k && k.neurons) Z.neurons += k.neurons;
    if (!k || !k.ok) {
      Z.diagnose.push(diagnose({ text: "", ki: k || {}, eingabeZeichen, versuch: nr }));
      Z.versuche.push({ nr, ok: false, klasse: k && k.status === 429 ? "kontingent" : "modell", grund: (k && k.fehler) || "keine Antwort" });
      break; // KI nicht verfügbar oder Kontingent erschöpft: nicht wiederholen
    }
    const ant = kiAntwortLesen(k.text, { erlaubteDateien: erlaubt, root, abbruch: k.abbruch });
    Z.diagnose.push(diagnose({ text: k.text, zerlegung: ant.zerlegung, umwandlung: ant.umwandlung, ki: k, eingabeZeichen, versuch: nr, auszugErlaubt: Z.auszugErlaubt, schwaerzen }));
    if (!ant.ok) {
      const grund = "Antwort unbrauchbar [" + ant.klasse + "]: " + ant.fehler.slice(0, 4).join(", ");
      Z.versuche.push({ nr, ok: false, klasse: ant.klasse || "format", grund });
      const dgA = /Dateiname/.test(ant.fehler.join(" ")) ? diagnoseFuer(["Umfang und Inhalt geprüft", false, "Dateiname"]) : ant.klasse === "format" || ant.klasse === "abgeschnitten" ? { kategorie: "antwortformat", hinweis: null } : { kategorie: null, hinweis: null };
      Z.versuche[Z.versuche.length - 1].kategorie = dgA.kategorie || ant.klasse;
      Z.vorher = { klasse: ant.klasse, kategorie: dgA.kategorie, hinweis: dgA.hinweis, grund: ant.fehler.slice(0, 4).join("; "), ausgabe: "" };
      // ab 2.66: leere Antwort bei vollständig verbrauchter Ausgabegrenze = Denkphase hat alles verbraucht (Modellgrenze,
      // weder Werkzeug- noch Fachfehler). Nächster Versuch nur unter geänderten Bedingungen; zweimal leer → Abbruch,
      // außer es ist ein (vom Ablauf freigegebenes) Ersatzmodell gesetzt.
      if (leerAntwort(k)) {
        Z.leereAnfragen = [...(Z.leereAnfragen || []), afp].slice(-6);
        Z.versuche[Z.versuche.length - 1].kategorie = "denkbudget";
        Z.versuche[Z.versuche.length - 1].ursacheArt = "modell";
        Z.knapp = (Z.knapp || 0) + 1;
        Z.vorher = { klasse: "modell", kategorie: "denkbudget", hinweis: "Deine letzte Antwort war leer: die Ausgabegrenze wurde vollständig vom Nachdenken verbraucht. Antworte diesmal sofort im verlangten Format – nur Kopfzeilen, der kleinste nötige Änderungsblock und ein kurzer Test, keine Erklärungen.", grund: "leere Antwort, Ausgabegrenze erreicht", ausgabe: "" };
        if (Z.knapp >= 2 && !ersatzModell) {
          Z.versuche[Z.versuche.length - 1].grund += " – auch mit kürzerem Kontext leer, Abbruch (kein Ersatzmodell freigegeben)";
          break;
        }
        continue;
      }
      // ab 2.60: Repository-Suche zu abgelehnten Angaben (wo steht der Suchtext wirklich, welche Datei gibt es)
      const bA = ant.klasse === "kontext" ? befundeZuAblehnung(a._karte, (ant.zerlegung && ant.zerlegung.aenderungen) || [], ant.fehler) : [];
      if (bA.length) {
        Z.befunde = [...(Z.befunde || []), ...bA].slice(-6);
        Z.versuche[Z.versuche.length - 1].befunde = bA.map((b) => b.slice(0, 300));
      }
      continue;
    }
    const fnGeaendert = geaenderteFunktionen(root, ant.diff);
    const aenderungZeilen = programmTeil(ant.diff).split("\n").filter((z) => /^[+-](?![+-]{2})/.test(z)).join("\n");
    const ab = abweichungPruefen(Z, { funktionen: fnGeaendert, aenderung: aenderungZeilen, vergleich: ant.vergleich });
    diagnoseEintragen(Z, { stufe: "versuch " + nr, datei: (ant.dateien || []).find((d) => !/^tests\//.test(d)) || null, funktion: fnGeaendert.join(", ") || null, ursache: ant.ursache, wahrscheinlichkeit: ant.wahrscheinlichkeit, vergleich: ant.vergleich || null, abweichung: ab.abweichung, unbelegt: ab.abweichung && !ab.begruendet });
    if (ab.abweichung && !ab.begruendet) {
      // Ursache gewechselt, ohne die frühere Diagnose mit einem Beleg zu widerlegen: kein Testlauf, eine Nachfrage
      Z.versuche.push({ nr, ok: false, klasse: "abweichung", kategorie: "diagnose_ohne_beleg", ursache: ant.ursache, wahrscheinlichkeit: ant.wahrscheinlichkeit, grund: ab.text });
      Z.vorher = { klasse: "abweichung", kategorie: "diagnose_ohne_beleg", hinweis: ab.text, grund: ab.text, ausgabe: "" };
      continue;
    }
    if (ant.wahrscheinlichkeit < grenzen.mindestWahrscheinlichkeit) {
      Z.versuche.push({ nr, ok: false, klasse: "fachlich", grund: "KI selbst unsicher (Wahrscheinlichkeit " + ant.wahrscheinlichkeit + ")", ursache: ant.ursache });
      Z.unsicher = { ursache: ant.ursache, begruendung: ant.begruendung };
      break;
    }
    // ab 2.65: keine Wiederholung eines erfolglosen Ansatzes – derselbe vollständige Vorschlag (Programm UND Tests), der
    // schon fachlich gescheitert ist, kostet keinen weiteren Testlauf; die KI erfährt, woran er scheiterte
    const fp = vorschlagFingerabdruck(ant.diff);
    const frueher = fp && Z.versuche.find((v) => v.fp === fp && !v.ok && v.klasse === "fachlich");
    if (frueher) {
      Z.versuche.push({ nr, ok: false, klasse: "wiederholung", kategorie: "wiederholung", fp, ursache: ant.ursache, wahrscheinlichkeit: ant.wahrscheinlichkeit, grund: "identisch mit Versuch " + frueher.nr + " (gescheitert: " + String(frueher.grund || "").slice(0, 160) + ")" });
      Z.vorher = { ...(Z.vorher || {}), klasse: "wiederholung", kategorie: "wiederholung", hinweis: "Dein Vorschlag ist Zeichen für Zeichen derselbe wie Versuch " + frueher.nr + ", der im Test gescheitert ist. Prüfe die Testausgabe unten erneut und wähle einen anderen Ansatz (andere Stelle, andere Ursache oder ergänzende Änderung).", grund: "Wiederholung von Versuch " + frueher.nr };
      continue;
    }
    // Prüfung ohne Ausführung (Umfang, gesperrte Bereiche, verbotene Inhalte, git apply --check, Gegenprüfung durch git)
    const e = vorschlagEinspielen(root, ant.diff, { nurPruefen: true });
    if (!e.ok) {
      const f = e.schritte.find((x) => !x[1]) || ["?", false, ""];
      const kl = /Umfang und Inhalt/.test(f[0]) ? "sicherheit" : "kontext";
      Z.versuche.push({ nr, ok: false, klasse: kl, ursache: ant.ursache, wahrscheinlichkeit: ant.wahrscheinlichkeit, schritte: e.schritte, tests: [], risiko: null, grund: f[0] + (f[2] ? ": " + String(f[2]).slice(0, 200) : "") });
      const dgE = diagnoseFuer(f);
      Z.versuche[Z.versuche.length - 1].kategorie = dgE.kategorie;
      Z.vorher = { klasse: kl, kategorie: dgE.kategorie, hinweis: dgE.hinweis, grund: f.slice(0, 3).join(": "), ausgabe: e.ausgabe };
      continue;
    }
    // ab 2.54: neue Tests statisch prüfen, bevor ein Testauftrag Zeit kostet (führt nichts aus)
    const tp = testDateienPruefen(root, ant.diff);
    // ab 2.60: Aufrufe nicht vorhandener Funktionen in neuen Tests (mit ähnlichen vorhandenen Namen als Befund)
    const tb = testBezeichnerPruefen(a._karte, ant.diff);
    if (!tb.ok) {
      tp.ok = false;
      tp.fehler = [...tp.fehler, ...tb.fehler];
      Z.befunde = [...(Z.befunde || []), ...tb.fehler.map((f) => f.text)].slice(-6);
    }
    // ab 2.61 (Blindtest fehler-12): Sichtbarkeit – App-Funktionen nur im Browser, Hilfen anderer Testdateien nie,
    // Node-Konstanten nicht im Browser. Befund nennt, wo es den Namen gibt und wie er erreichbar wird.
    const tu = testUmfangPruefen(root, a._karte, ant.diff);
    if (!tu.ok) {
      tp.ok = false;
      tp.fehler = [...tp.fehler, ...tu.fehler.filter((f) => !tp.fehler.some((g) => g.text === f.text))];
      Z.befunde = [...(Z.befunde || []), ...tu.fehler.map((f) => f.text)].slice(-6);
    }
    if (!tp.ok) Z.programmAenderung = programmTeil(ant.diff);
    if (!tp.ok) {
      const kat = tp.fehler[0].kategorie;
      const dg = diagnoseFuer(["Neue Tests geprüft", false, tp.fehler.map((f) => f.text).join("; ")]);
      Z.versuche.push({ nr, ok: false, klasse: "testdatei", kategorie: dg.kategorie || kat, ursache: ant.ursache, wahrscheinlichkeit: ant.wahrscheinlichkeit, schritte: [...e.schritte, ["Neue Tests geprüft (Dateiname, Importe, Erwartungen, Aktionen)", false, tp.fehler.map((f) => f.text).join("; ").slice(0, 400)]], tests: [], risiko: null, grund: "Neue Tests geprüft: " + tp.fehler.map((f) => f.text).join("; ").slice(0, 300) });
      Z.vorher = { klasse: "testdatei", kategorie: dg.kategorie, hinweis: dg.hinweis, grund: tp.fehler.map((f) => f.text).join("; ").slice(0, 400), ausgabe: "" };
      continue;
    }
    // ab 2.64: Folgeänderungen über Dateigrenzen schon hier (vertrauenswürdig, ohne Testlauf): entfernte/umbenannte
    // Funktion mit verbliebenen Aufrufern → sofort überarbeiten; die Aufrufstellen kommen in den Kontext des nächsten Versuchs
    const fa = folgeaenderungen(root, ant.diff);
    if (fa.stellen.length) Z.folgeStellen = fa.stellen.slice(0, 8).map((x) => ({ datei: x.datei, zeile: x.zeile, name: x.name }));
    if (!fa.ok) {
      Z.programmAenderung = programmTeil(ant.diff);
      const t = fa.block.join("; ").slice(0, 400);
      Z.versuche.push({ nr, ok: false, klasse: "folgen", kategorie: "folgeaenderung_fehlt", ursache: ant.ursache, wahrscheinlichkeit: ant.wahrscheinlichkeit, schritte: [...e.schritte, ["Folgeänderungen in anderen Dateien", false, t]], tests: [], risiko: null, grund: "Folgeänderungen: " + t });
      Z.vorher = { klasse: "folgen", kategorie: "folgeaenderung_fehlt", hinweis: "Deine Änderung bricht Aufrufe in anderen Dateien. Ändere diese Aufrufe im selben Vorschlag mit (die Stellen stehen unten im Kontext) oder behalte Namen und Parameter bei.", grund: t, ausgabe: "" };
      continue;
    }
    if (fa.hinweise.length) Z.befunde = [...(Z.befunde || []), ...fa.hinweise].slice(-6);
    // ab 2.69: neuer Eintrag einer vorhandenen Familie (Befundart, Kategorie, Ergebnisart …), der in vollständigen
    // Geschwisterlisten fehlt – wie die Folgeänderungen ohne Testlauf zurück an die KI; Stellen kommen in den Kontext
    const ef = eintragPruefung(root, ant.diff);
    if (ef.stellen.length) Z.folgeStellen = [...(Z.folgeStellen || []), ...ef.stellen.map((x) => ({ datei: x.datei, zeile: x.zeile, name: x.name }))].slice(0, 10);
    if (!ef.ok) {
      Z.programmAenderung = programmTeil(ant.diff);
      const t = ef.block.join("; ").slice(0, 400);
      Z.versuche.push({ nr, ok: false, klasse: "folgen", kategorie: "eintrag_fehlt", ursache: ant.ursache, wahrscheinlichkeit: ant.wahrscheinlichkeit, schritte: [...e.schritte, ["Neue Einträge an allen vergleichbaren Stellen", false, t]], tests: [], risiko: null, grund: "Einträge: " + t });
      Z.vorher = { klasse: "folgen", kategorie: "eintrag_fehlt", hinweis: "Dein neuer Eintrag fehlt an Stellen, an denen alle vergleichbaren Einträge geführt werden (die Stellen stehen unten im Kontext). Ergänze ihn dort im selben Vorschlag oder begründe, warum er dort nicht hingehört.", grund: t, ausgabe: "" };
      continue;
    }
    if (ef.hinweise.length) Z.befunde = [...(Z.befunde || []), ...ef.hinweise].slice(-6);
    const bz = bezugPruefen(root, ant.diff);
    const tests = [...new Set([...ant.tests, ...a.tests])].filter((t) => /^tests\/[\w.-]+\.spec\.mjs$/.test(t)).slice(0, 5);
    Z.bezug = bz;
    Z.offen = { nr, diff: ant.diff, ursache: ant.ursache, wahrscheinlichkeit: ant.wahrscheinlichkeit, begruendung: ant.begruendung, tests, risiko: risikoBewerten(e.pruefung, a._karte), pruefung: e.pruefung.dateien, regression: neueTestTitel(ant.diff).slice(0, 5) };
    return Z;
  }
  Z.ende = Z.unsicher ? "unsicher" : "fehlgeschlagen";
  return Z;
}

/* ab 2.69: Einträge-Prüfung auf dem im Speicher angewandten Vorschlag (Programmdateien) gegen die Tests des Repositorys.
   Lässt sich der Vorschlag nicht anwenden, entscheidet die bestehende Prüfung (keine Aussage). */
export function eintragPruefung(root, diff) {
  try {
    const { vor, nach, unklar } = staende(root, diff);
    if (unklar.length) return { ok: true, block: [], hinweise: [], stellen: [] };
    const rest = Object.fromEntries(Object.entries(dateienLesen(root)).filter(([f]) => f.startsWith("tests/")));
    return eintraegeFehlen(vor, nach, rest);
  } catch {
    return { ok: true, block: [], hinweise: [], stellen: [] };
  }
}

/* ab 2.64: Ausschnitte um Aufrufstellen (nur Programmdateien der Karte, geschwärzt, begrenzt) */
export function folgeAusschnitte(root, stellen, karte = null) {
  const K = karte || komponentenKarte(root);
  const teile = [];
  for (const st of stellen) {
    if (!/^(js|server)\/[\w.-]+\.m?js$/.test(st.datei) || !K.inhalt[st.datei] || !Number.isInteger(st.zeile)) continue;
    const z = K.inhalt[st.datei].split("\n");
    const von = Math.max(1, st.zeile - 6),
      bis = Math.min(z.length, st.zeile + 6);
    if (teile.some((t) => t.datei === st.datei && von <= t.bis && bis >= t.von)) continue;
    const r = schwaerzen(z.slice(von - 1, bis).join("\n"));
    teile.push({ datei: st.datei, von, bis, text: r.text, nachgefordert: "Aufruf von " + st.name });
  }
  return { teile, dateien: [...new Set(teile.map((t) => t.datei))], geschwaerzt: 0 };
}

/* Testschritt: läuft im isolierten Auftrag (bzw. lokal im git worktree). Hier läuft vorgeschlagener Code. */
export function testen({ cwd, zustand, testsAusfuehren = true, grenzen = GRENZEN, pwConfig }) {
  const o = zustand && zustand.offen;
  if (!o || typeof o.diff !== "string") return { ok: false, schritte: [["Vorschlag vorhanden", false, ""]], tests: [], ausgabe: "" };
  const tests = (o.tests || []).filter((t) => /^tests\/[\w.-]+\.spec\.mjs$/.test(t)).slice(0, 5);
  const regression = (Array.isArray(o.regression) ? o.regression : []).filter((x) => x && /^tests\/[\w.-]+\.spec\.mjs$/.test(x.datei) && typeof x.titel === "string").slice(0, 5);
  const abnahme = testsAusfuehren ? abnahmeGueltig(zustand.abnahme) : [];
  // ab 2.55: bei einer Verbesserung muss der Abnahmetest vorab (ohne Änderung) fachlich scheitern
  // ab 2.56 ebenso bei Abnahmefällen eines Entwicklungsauftrags
  const abnahmeVorher = vorabNoetig(zustand);
  // ab 2.62: betroffene Tests (Aufrufer der geänderten Funktionen) zusätzlich, Abnahmetests der Übung ausgenommen
  const r = anwendenIn(cwd, o.diff, testsAusfuehren ? tests : [], { testZeitMs: grenzen.testZeitMs, pwConfig, regression: testsAusfuehren ? regression : [], abnahme, abnahmeVorher, betroffene: testsAusfuehren });
  // ab 2.61: die Ausgabe des verborgenen Abnahmetests geht nur ins Auftragsprotokoll (für den Gründer), nie in das
  // Ergebnis, das der nächste Vorschlagsauftrag liest
  if (r.abnahmeAusgabe) console.error("[Abnahmetest – nur Protokoll, nicht an die KI]\n" + r.abnahmeAusgabe);
  return { nr: o.nr, ok: r.ok, schritte: r.schritte, tests: r.tests || [], ausgabe: r.ausgabe || "" };
}

/* Abschluss: letztes Testergebnis auswerten, Bericht. Der Diff stammt aus dem Zustand des Vorschlagsauftrags. */
export function abschluss(zustand, test, { uhr = () => Date.now() } = {}) {
  const Z = JSON.parse(JSON.stringify(zustand));
  if (!Z.ende && Z.offen) testAuswerten(Z, test);
  if (!Z.ende) Z.ende = Z.unsicher ? "unsicher" : "fehlgeschlagen";
  const B = { version: 3, start: new Date(Z.start).toISOString(), ergebnis: Z.ende, versuche: Z.versuche, kiAufrufe: Z.kiAufrufe, ...(Z.gespart ? { gespart: Z.gespart } : {}), neurons: Z.neurons, grenzen: GRENZEN, stoerung: Z.stoerung, analyse: Z.analyse, diagnose: Z.diagnose || [], dauerSek: Math.round((uhr() - Z.start) / 1000) };
  if (Z.fehler) B.fehler = Z.fehler;
  // ab 2.56: welche unabhängige Abnahme galt (nur Datei, Titel und Zahl der Fälle – keine Inhalte)
  B.abnahme = abnahmeGueltig(Z.abnahme).map((x) => ({ datei: x.datei, titel: x.titel, faelle: x.faelle ? x.faelle.length : 0 }));
  if (Z.unsicher) B.unsicher = Z.unsicher;
  if (Z.testsNichtAusfuehrbar) B.testsNichtAusfuehrbar = true;
  if (Z.ende === "korrektur_bereit" && Z.erfolg) {
    const e = Z.erfolg;
    const ant = { ursache: e.ursache, wahrscheinlichkeit: e.wahrscheinlichkeit, begruendung: e.begruendung };
    Object.assign(B, { zweig: "ki/korrektur-" + Z.stoerung.id, diff: e.diff, ursache: e.ursache, wahrscheinlichkeit: e.wahrscheinlichkeit, begruendung: e.begruendung, risiko: e.risiko, tests: e.tests });
    B.commitNachricht = "KI-Korrektur " + Z.stoerung.id + ": " + schwaerzen(kurz(e.ursache, 60)).text + "\n\nVorbereitet vom eigenen KI-Worker im geschützten Ablauf (ohne Claude). Nur zur Prüfung durch den Gründer.";
    B.prText = prText(B, { ant, risiko: e.risiko });
  }
  return B;
}

/* Der Kreislauf lokal in einem Prozess (gleiche Schritte wie im Ablauf). ki: async (messages) => {ok, text, neurons}. */
export async function reparieren({ root, stoerung, ki, probe = false, uhr = () => Date.now(), testsAusfuehren = true, grenzen = GRENZEN, pwConfig, abnahme = [] }) {
  if (probe) {
    const t0 = uhr();
    const a = analysieren(root, stoerung);
    const B = { version: 2, start: new Date(t0).toISOString(), ergebnis: null, versuche: [], kiAufrufe: 0, neurons: 0, grenzen };
    if (!a.stoerung) return Object.assign(B, { ergebnis: "ungueltig", fehler: a.fehler, dauerSek: 0 });
    Object.assign(B, { stoerung: a.stoerung, analyse: analyseKurz(a), dauerSek: Math.round((uhr() - t0) / 1000) });
    if (!a.ok) return Object.assign(B, { ergebnis: "keine_kandidaten", fehler: a.fehler });
    return Object.assign(B, { ergebnis: "probe", hinweis: "nur Analyse – kein KI-Aufruf, kein Zweig" });
  }
  let Z = await vorschlagen({ root, stoerung, ki, uhr, grenzen, abnahme });
  let wt = null,
    zweig = null;
  try {
    while (Z.offen && !Z.ende) {
      if (!wt) {
        zweig = "ki/korrektur-" + Z.stoerung.id;
        wt = arbeitsverzeichnis(root, zweig);
        if (!wt.ok) {
          wt = null;
          return Object.assign(abschluss(Object.assign(Z, { offen: null, ende: "abgebrochen" }), null, { uhr }), { fehler: ["isoliertes Arbeitsverzeichnis nicht anlegbar"] });
        }
      }
      const t = testen({ cwd: wt.dir, zustand: Z, testsAusfuehren, grenzen, pwConfig });
      zuruecksetzen(wt.dir);
      Z = await vorschlagen({ root, zustand: Z, test: t, ki, uhr, grenzen });
    }
    const B = abschluss(Z, null, { uhr });
    if (B.ergebnis !== "korrektur_bereit") {
      if (wt) aufraeumen(root, wt.dir, zweig);
      B.zweig = null;
      return B;
    }
    // Commit auf dem Zweig im isolierten Verzeichnis – mit dem Diff aus dem Vorschlagsschritt (nicht aus dem Test)
    const e = vorschlagEinspielen(wt.dir, B.diff);
    sh("git", ["add", "--", ...e.pruefung.dateien.map((d) => d.datei)], { cwd: wt.dir });
    const c = e.ok && sh("git", ["-c", "user.name=vivalink-ki-korrektur", "-c", "user.email=ki-korrektur@users.noreply.github.com", "commit", "-q", "-m", B.commitNachricht], { cwd: wt.dir });
    if (!c || !c.ok) {
      aufraeumen(root, wt.dir, zweig);
      return Object.assign(B, { ergebnis: "abgebrochen", zweig: null, fehler: ["Commit nicht möglich"] });
    }
    const fp = sh("git", ["format-patch", "-1", "--stdout", "HEAD"], { cwd: wt.dir });
    aufraeumen(root, wt.dir, zweig, { zweigBehalten: true });
    wt = null;
    if (fp.ok) B.patch = fp.out;
    return B;
  } catch (err) {
    if (wt) aufraeumen(root, wt.dir, zweig);
    return Object.assign(abschluss(Object.assign(Z, { offen: null, ende: "abgebrochen" }), null, { uhr }), { zweig: null, fehler: [String((err && err.message) || err).slice(0, 300)] });
  }
}

export function prText(B, e) {
  const s = (t) => schwaerzen(t).text;
  const v = B.versuche.map((x) => "- Versuch " + x.nr + ": " + (x.ok ? "bestanden" : "gescheitert – " + s(x.grund || "")) + (x.tests && x.tests.length ? " (" + x.tests.map((t) => t.zahlen || (t.ok ? "ok" : "fehlgeschlagen")).join("; ") + ")" : "")).join("\n");
  return [
    "## Korrekturvorschlag des eigenen KI-Workers (ohne Claude)",
    "",
    "**Störung:** `" + B.stoerung.fehlerkennung + "` (" + s(B.stoerung.titel || B.stoerung.komponente || "") + ", Version " + (B.stoerung.version || "?") + ")",
    "",
    "**Wahrscheinlichste Ursache** (Einschätzung der KI, Wahrscheinlichkeit " + Math.round(e.ant.wahrscheinlichkeit * 100) + " %): " + s(e.ant.ursache),
    "",
    "**Begründung:** " + s(e.ant.begruendung || "–"),
    "",
    "**Betroffene Dateien (Analyse):** " + B.analyse.kandidaten.map((k) => "`" + k.datei + "`").join(", "),
    "",
    "**Risiko:** " + (e.risiko ? e.risiko.stufe + " – " + (e.risiko.gruende.join("; ") || "nur Tests/Dokumentation") + ". " + e.risiko.hinweis : "unbekannt"),
    "",
    "**Tests im isolierten Verzeichnis:**",
    v,
    "",
    "Die vollständige Testsuite (Chromium und WebKit) läuft zusätzlich als Pflichtprüfung `test` dieses Pull Requests.",
    "",
    "**Wichtig: Grüne Tests sind kein Nachweis, dass diese Korrektur sicher und fachlich richtig ist.** Die Tests prüfen nur, was sie abdecken; der Vorschlag stammt von einer KI und muss vor einer Übernahme als Diff gelesen und fachlich beurteilt werden. Der vorgeschlagene Code lief ausschließlich in einem isolierten Testauftrag (keine Rechte, keine Zugangsdaten, eigener Benutzer ohne Netz nach außen); dieser Pull Request wurde mit dem Diff aus dem Vorschlagsauftrag erstellt und dort erneut geprüft.",
    "",
    "**Grenzen:** " + B.kiAufrufe + " von " + B.grenzen.kiAufrufe + " KI-Aufrufen, " + B.versuche.length + " von " + B.grenzen.versuche + " Versuchen. Nichts wurde zusammengeführt oder veröffentlicht. Entwurf – erst nach Prüfung durch den Gründer als bereit markieren.",
  ].join("\n");
}

function zustandVorher(f) {
  try {
    return f ? (JSON.parse(readFileSync(f, "utf8")).diagnose || []).map((d) => d.versuch) : [];
  } catch {
    return [];
  }
}

const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli) {
  const arg = (n) => {
    const i = process.argv.indexOf(n);
    return i > 0 ? process.argv[i + 1] : null;
  };
  const lies = (f) => (f ? JSON.parse(readFileSync(f, "utf8")) : null);
  const liesOpt = (f) => {
    try {
      return lies(f);
    } catch {
      return null; // fehlendes/kaputtes Testergebnis zählt als „nicht ausgeführt“
    }
  };
  const modus = process.argv[2];
  const kiAusUmgebung = () => {
    const url = process.env.KI_URL;
    if (!(url && process.env.ACTIONS_ID_TOKEN_REQUEST_URL)) {
      console.error("KI_URL oder GitHub-Nachweis (id-token) fehlt.");
      process.exit(2);
    }
    // KI_MODELL: optional, nur Modelle aus der Liste des KI-Workers (der Worker prüft selbst; Unbekanntes → 400)
    const modell = /^@cf\/[\w.-]+\/[\w.-]+$/.test(process.env.KI_MODELL || "") ? process.env.KI_MODELL : null;
    return kiCodeClient({ url, oidc: githubOidc("vivalink-ki"), modell });
  };
  const aus = arg("--aus");
  if (modus === "vorschlagen" && aus) {
    const uebung = /^(fehler|verbesserung)-[0-9]{1,2}$/.test(process.env.KK_UEBUNG || "");
    const verfahren = VERFAHREN.includes(process.env.KK_VERFAHREN || "") ? process.env.KK_VERFAHREN : "bloecke";
    // ab 2.56: Abnahmefälle eines Entwicklungsauftrags (vom Schritt „stoerung“ geprüft in ki-abnahme.json abgelegt)
    const abnahme = uebung ? abnahmeLaden(process.env.KK_UEBUNG) : abnahmeGueltig(liesOpt(arg("--abnahme")) || []);
    const Z = await vorschlagen({ root: process.cwd(), stoerung: lies(arg("--stoerung")), zustand: lies(arg("--zustand")), test: liesOpt(arg("--test")), ki: kiAusUmgebung(), zeitGrenze: GRENZEN.ablaufMs, auszugErlaubt: uebung, verfahren, abnahme });
    writeFileSync(aus, JSON.stringify(Z));
    console.log(JSON.stringify({ ende: Z.ende, offen: Z.offen ? { nr: Z.offen.nr, dateien: Z.offen.pruefung, tests: Z.offen.tests, regression: (Z.offen.regression || []).length } : null, versuche: Z.versuche.map((v) => ({ nr: v.nr, ok: v.ok, klasse: v.klasse || null, grund: v.grund })), kiAufrufe: Z.kiAufrufe }));
    // Diagnose dieses Auftrags (nur technische Metadaten; Auszug nur bei Übung, geschwärzt und entschärft)
    const neu = (Z.diagnose || []).filter((d) => !(zustandVorher(arg("--zustand")) || []).includes(d.versuch));
    // ab 2.50 zusätzlich im Protokoll (dieselben Angaben wie in der Zusammenfassung, die über die Programmierschnittstelle
    // nicht lesbar ist): Metadaten immer, der geschwärzte Auszug nur bei Übungen
    for (const d of neu) console.log(protokollSicher("Diagnose " + diagnoseText(d).replace(/`/g, "") + (d.auszug ? "\n--- Antwortauszug (geschwärzt, gekürzt) ---\n" + d.auszug + "\n--- Ende Auszug ---" : "")));
    if (process.env.GITHUB_STEP_SUMMARY) {
      const txt = neu.map((d) => diagnoseText(d) + (d.auszug ? "\n\n<details><summary>Antwortauszug (geschwärzt, gekürzt)</summary>\n\n<pre>" + d.auszug.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</pre>\n</details>" : "")).join("\n\n");
      if (txt) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "\n### Diagnose der KI-Antworten\n\n" + txt + "\n");
    }
    process.exit(0);
  } else if (modus === "testen" && aus) {
    // Läuft im isolierten Auftrag. Ergebnis wird vom nächsten Auftrag nur als ungeprüfte Angabe gelesen.
    const t = testen({ cwd: process.cwd(), zustand: lies(arg("--zustand")) });
    writeFileSync(aus, JSON.stringify(t));
    console.log(JSON.stringify({ ok: t.ok, schritte: t.schritte.map((x) => x[0] + ": " + (x[1] ? "ok" : "nein")) }));
    process.exit(0);
  } else if (modus === "abschluss" && aus) {
    const B = abschluss(lies(arg("--zustand")), liesOpt(arg("--test")));
    writeFileSync(aus, JSON.stringify(B, null, 2));
    console.log(JSON.stringify({ ergebnis: B.ergebnis, versuche: B.versuche.length, kiAufrufe: B.kiAufrufe }));
    process.exit(0);
  }
  const sf = arg("--stoerung"),
    bf = arg("--bericht") || "ki-korrektur-bericht.json";
  if (!sf) {
    console.log("Aufruf: node scripts/ki-reparatur.mjs --stoerung <s.json> --bericht <b.json> [--probe] | vorschlagen … | testen … | abschluss … (siehe Kopf der Datei)");
    process.exit(2);
  }
  const probe = process.argv.includes("--probe");
  const B = await reparieren({ root: process.cwd(), stoerung: lies(sf), probe, ki: probe ? null : kiAusUmgebung() });
  writeFileSync(bf, JSON.stringify(B, null, 2));
  console.log(JSON.stringify({ ergebnis: B.ergebnis, zweig: B.zweig || null, versuche: B.versuche.length, kiAufrufe: B.kiAufrufe, dauerSek: B.dauerSek }));
  process.exit(["korrektur_bereit", "probe"].includes(B.ergebnis) ? 0 : 1);
}
