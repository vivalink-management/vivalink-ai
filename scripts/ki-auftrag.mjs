/* ab 2.56: Entwicklungsaufträge aus der App für den geschützten Korrekturablauf (quelle=auftrag).

   Ziel: Der Gründer muss technische Entwicklungsaufträge nicht mehr selbst formulieren. Die App (js/fortschritt.js,
   vpEntwicklungsauftrag) bereitet aus einem Verbesserungspotenzial einen vollständigen Auftrag vor – Anforderung, Nutzen,
   bisheriges Verhalten und VORAB festgelegte Abnahmekriterien. Gestartet wird er nur von Hand (workflow_dispatch, Eingabe
   „auftrag“, Text aus der App eingefügt); KI_KORREKTUR_AUTO bleibt aus, das Ergebnis ist höchstens ein Entwurfs-PR.

   Unabhängige Abnahme ohne Code im Auftrag: Optional enthält der Auftrag „faelle“ – reine DATEN (Funktionsname,
   Argumente, erwartetes Ergebnis). Daraus erzeugt dieser feste, für die KI gesperrte Baustein zur Testzeit den Abnahmetest
   tests/ki-abnahme-auftrag.spec.mjs. Die Fälle gelangen nie in eine KI-Anfrage (nur Anforderung und Kriterien als Text);
   die programmierende KI kann sie weder sehen noch ändern. Ein Auftrag ohne Fälle hat KEINE unabhängige Abnahme: Er wird
   so gekennzeichnet und zählt nie als vollständiger Nachweis. */

export const AUFTRAG_MAX_ZEICHEN = 12000;
export const AUFTRAG_ARTEN = Object.freeze(["verbesserung", "fehlerbehebung"]);
export const ABNAHME_AUFTRAG_DATEI = "tests/ki-abnahme-auftrag.spec.mjs";
const KENNUNG_RE = /^[A-Za-z0-9_.-]{3,80}$/;
const FUNKTION_RE = /^[a-z][A-Za-z0-9_]{2,40}$/;
// Keine Funktionen mit Außenwirkung, Zeitsteuerung oder Codeausführung – Fälle prüfen nur reine Berechnungen
const FUNKTION_GESPERRT = new Set(["eval", "fetch", "open", "close", "alert", "confirm", "prompt", "setTimeout", "setInterval", "importScripts", "postMessage", "requestAnimationFrame", "queueMicrotask", "structuredClone", "print", "stop", "focus", "blur", "scroll", "scrollTo", "scrollBy", "moveTo", "resizeTo"]);
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/* Fälle: [{funktion, argumente, erwartet}] – nur JSON-Daten; 1 bis 12 Fälle, zusammen höchstens 4000 Zeichen */
export function faelleGueltig(F) {
  if (!Array.isArray(F) || !F.length || F.length > 12) return null;
  const L = [];
  for (const f of F) {
    if (!f || typeof f !== "object" || !FUNKTION_RE.test(String(f.funktion || "")) || FUNKTION_GESPERRT.has(f.funktion)) return null;
    if (!Array.isArray(f.argumente) || f.argumente.length > 6 || !("erwartet" in f) || f.erwartet === undefined) return null;
    let a, e;
    try {
      a = JSON.parse(JSON.stringify(f.argumente));
      e = JSON.parse(JSON.stringify(f.erwartet));
    } catch {
      return null;
    }
    L.push({ funktion: f.funktion, argumente: a, erwartet: e });
  }
  return JSON.stringify(L).length <= 4000 ? L : null;
}

/* Auftrag prüfen (Text aus der Eingabe des Ablaufs). Ergebnis: { ok, auftrag } oder { ok:false, grund } */
export function auftragPruefen(roh) {
  const t = typeof roh === "string" ? roh.trim() : "";
  if (!t) return { ok: false, grund: "Auftrag leer" };
  if (t.length > AUFTRAG_MAX_ZEICHEN) return { ok: false, grund: "Auftrag zu lang" };
  let A;
  try {
    A = JSON.parse(t);
  } catch {
    return { ok: false, grund: "Auftrag ist kein gültiges JSON (bitte unverändert aus der App kopieren)" };
  }
  if (!A || typeof A !== "object" || Array.isArray(A)) return { ok: false, grund: "Auftrag unlesbar" };
  const art = AUFTRAG_ARTEN.includes(A.art) ? A.art : null;
  const kennung = KENNUNG_RE.test(String(A.kennung || "")) ? String(A.kennung) : null;
  const titel = text(A.titel, 160);
  const anforderung = text(A.anforderung, 3000);
  const kriterien = (Array.isArray(A.abnahmekriterien) ? A.abnahmekriterien : []).map((k) => text(k, 400)).filter(Boolean).slice(0, 10);
  if (!art) return { ok: false, grund: "Art fehlt (verbesserung oder fehlerbehebung)" };
  if (!kennung) return { ok: false, grund: "Kennung fehlt oder ungültig" };
  if (titel.length < 5 || anforderung.length < 20 || !kriterien.length) return { ok: false, grund: "Auftrag unvollständig (Titel, Anforderung, Abnahmekriterien)" };
  let faelle = null;
  if (A.faelle !== undefined && A.faelle !== null) {
    faelle = faelleGueltig(A.faelle);
    if (!faelle) return { ok: false, grund: "Abnahmefälle ungültig (nur Daten: Funktionsname, Argumente, erwartetes Ergebnis; höchstens 12)" };
  }
  // ab 2.57: ursprüngliche Fehlerkennung (z. B. „err:sync.merge“), damit die Analyse die Meldestelle im Code findet;
  // optional (ältere Aufträge ohne sie bleiben gültig), nur technische Zeichen
  const fk = String(A.fehlerkennung || "");
  if (fk && !/^[\w:.\-/]{2,80}$/.test(fk)) return { ok: false, grund: "Fehlerkennung ungültig" };
  return { ok: true, auftrag: { art, kennung, fehlerkennung: fk || null, titel, komponente: text(A.komponente, 120) || "App", anforderung, nutzen: text(A.nutzen, 600), bisher: text(A.bisher, 600), abnahmekriterien: kriterien, faelle, herkunft: text(A.herkunft, 40) || "eingabe" } };
}

/* Störung für die KI: nur Text (Anforderung, Kriterien) – die Fälle bleiben draußen */
export function auftragStoerung(A, runId = "0") {
  const id = "auftrag-" + A.kennung.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 20) + "-" + String(runId).slice(-8); // Zweig ki/korrektur-<id> ≤ 40 Zeichen
  // Fehlerkennung = ursprüngliche Störung (falls bekannt), sonst die Auftragskennung; die Auftragskennung selbst bleibt als
  // „kennung“ erhalten (Rückmeldung des Ergebnisses an die App)
  const s = { id, titel: A.titel, fehlerkennung: A.fehlerkennung || A.kennung, kennung: A.kennung, komponente: A.komponente, beschreibung: A.anforderung, erwartet: A.abnahmekriterien.map((k, i) => i + 1 + ") " + k).join(" "), tatsaechlich: A.bisher, auftrag: A.art };
  return A.art === "verbesserung" ? { ...s, art: "verbesserung", nutzen: A.nutzen } : s;
}

/* Abnahme-Eintrag für den Zustand des Ablaufs (vom vertrauenswürdigen Vorschlagsauftrag gesetzt) */
export const auftragAbnahme = (A) => (A && A.faelle ? [{ datei: ABNAHME_AUFTRAG_DATEI, titel: "Abnahme Auftrag " + A.kennung, faelle: A.faelle }] : []);

/* Fester Abnahmetest aus Daten. Jeder Wert wird über JSON eingesetzt – kein Text aus dem Auftrag wird zu Code. */
export function abnahmeSpecText(titel, faelle) {
  const F = faelleGueltig(faelle);
  if (!F) throw new Error("Abnahmefälle ungültig");
  return [
    "// Erzeugt vom Korrekturablauf aus den Abnahmefällen eines Entwicklungsauftrags (scripts/ki-auftrag.mjs) – nur zur Testzeit.",
    'import { test, expect } from "@playwright/test";',
    'import { guard, open } from "./helpers.mjs";',
    "const FAELLE = " + JSON.stringify(F) + ";",
    "test(" + JSON.stringify(titel) + ", async ({ page }) => {",
    "  const g = await guard(page);",
    "  await open(page);",
    "  const r = await page.evaluate(async (F) => {",
    "    const R = [];",
    "    for (const f of F) {",
    "      try {",
    "        const fn = globalThis[f.funktion];",
    '        if (typeof fn !== "function") { R.push({ fehlt: f.funktion }); continue; }',
    "        const w = await fn(...f.argumente);",
    "        R.push({ wert: w === undefined ? null : JSON.parse(JSON.stringify(w)) });",
    "      } catch (e) {",
    "        R.push({ fehler: String((e && e.message) || e) });",
    "      }",
    "    }",
    "    return R;",
    "  }, FAELLE);",
    '  for (let i = 0; i < FAELLE.length; i++) expect(r[i], "Fall " + (i + 1) + ": " + FAELLE[i].funktion).toEqual({ wert: FAELLE[i].erwartet });',
    "  expect(g.external).toEqual([]);",
    "  expect(g.errors).toEqual([]);",
    "});",
    "",
  ].join("\n");
}
