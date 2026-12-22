// 2.56: Entwicklungsaufträge aus der App für den geschützten Korrekturablauf (quelle=auftrag).
// Prüft ohne Netz und ohne KI: Der Auftrag ist nur Daten und wird streng geprüft; Abnahmefälle gelangen nie in die
// Störung (KI-Anfrage); aus den Fällen entsteht ein fester Abnahmetest, in den kein Auftragstext als Code gelangt; ein
// Auftrag ohne Fälle hat keine unabhängige Abnahme (gekennzeichnet); Übung und Auftrag lassen sich nicht mischen; der
// generierte Abnahmetest besteht bei erfülltem Verhalten und scheitert sonst aus FACHLICHEM Grund (echter Testlauf).
import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { auftragPruefen, auftragStoerung, auftragAbnahme, abnahmeSpecText, faelleGueltig, ABNAHME_AUFTRAG_DATEI } from "../scripts/ki-auftrag.mjs";
import { stoerungHolen, ZWEIG_RE } from "../scripts/ki-korrektur-ablauf.mjs";
import { abnahmeGueltig, abnahmeTesten, KORREKTUR, umgebungOhneZugang } from "../scripts/ki-korrektur.mjs";
import { vorabNoetig, abschluss } from "../scripts/ki-reparatur.mjs";
import { stoerungLesen, kiAnfrage, analysieren } from "../scripts/ki-analyse.mjs";
import { fehlschlagGrund } from "../scripts/ki-testpruefung.mjs";

const root = new URL("..", import.meta.url).pathname;
const basis = {
  art: "verbesserung",
  kennung: "vp_rep_sync_haengt_1a2b3c4d",
  titel: "Wiederholt erfolglose Reparatur: Synchronisierung hängt",
  anforderung: "Ursache der wiederkehrenden Störung beheben, sodass keine Reparatur mehr nötig ist.",
  nutzen: "4/5 – 3 Reparaturverfahren ohne Wirkung",
  bisher: "3 Reparaturverfahren ohne Wirkung",
  abnahmekriterien: ["Ein neuer Regressionstest scheitert ohne die Änderung aus fachlichem Grund.", "Alle bestehenden Tests bleiben grün."],
  herkunft: "app",
};
const faelle = [{ funktion: "finParseCsv", argumente: ["Datum;Betrag\n"], erwartet: { ok: false, error: "Keine Zeilen gefunden" } }];

test("Auftrag: vollständige Aufträge gültig, unvollständige, fremde oder zu große abgelehnt", () => {
  expect(auftragPruefen(JSON.stringify(basis))).toMatchObject({ ok: true, auftrag: { art: "verbesserung", kennung: basis.kennung, faelle: null } });
  expect(auftragPruefen("")).toMatchObject({ ok: false, grund: "Auftrag leer" });
  expect(auftragPruefen("{kein json")).toMatchObject({ ok: false });
  expect(auftragPruefen("[1,2]").ok).toBe(false);
  expect(auftragPruefen(JSON.stringify({ ...basis, art: "neu" })).ok).toBe(false);
  expect(auftragPruefen(JSON.stringify({ ...basis, kennung: "a b" })).ok).toBe(false);
  expect(auftragPruefen(JSON.stringify({ ...basis, anforderung: "zu kurz" })).ok).toBe(false);
  expect(auftragPruefen(JSON.stringify({ ...basis, abnahmekriterien: [] })).ok).toBe(false); // Kriterien müssen vorher feststehen
  expect(auftragPruefen(JSON.stringify({ ...basis, anforderung: "x".repeat(13000) }))).toMatchObject({ ok: false, grund: "Auftrag zu lang" });
  // Fälle sind reine Daten: kein Code, keine Funktionen mit Außenwirkung, höchstens 12
  expect(auftragPruefen(JSON.stringify({ ...basis, faelle })).auftrag.faelle).toEqual(faelle);
  for (const f of ["fetch", "eval", "setTimeout", "x;alert", "a.b", "Function", "(()=>1)", ""]) expect(faelleGueltig([{ funktion: f, argumente: [], erwartet: 1 }]), f).toBeNull();
  expect(faelleGueltig([{ funktion: "finParseCsv", argumente: [] }])).toBeNull(); // ohne erwartetes Ergebnis keine Abnahme
  expect(faelleGueltig(Array.from({ length: 13 }, () => faelle[0]))).toBeNull();
  expect(faelleGueltig([{ funktion: "finParseCsv", argumente: ["x".repeat(5000)], erwartet: 1 }])).toBeNull();
  expect(auftragPruefen(JSON.stringify({ ...basis, faelle: [{ funktion: "fetch", argumente: ["https://example.org"], erwartet: 1 }] })).ok).toBe(false);
});

test("Auftrag → Störung: nur Text für die KI, Fälle bleiben draußen; Zweigname gültig; Art Verbesserung bzw. Fehlerbehebung", () => {
  const A = auftragPruefen(JSON.stringify({ ...basis, faelle })).auftrag;
  const s = auftragStoerung(A, "50999999999");
  expect(JSON.stringify(s)).not.toContain("finParseCsv");
  expect(JSON.stringify(s)).not.toContain("Keine Zeilen gefunden");
  expect(ZWEIG_RE.test("ki/korrektur-" + s.id)).toBe(true);
  const L = stoerungLesen(s);
  expect(L.ok).toBe(true);
  expect(L.stoerung.art).toBe("verbesserung");
  // die KI-Anfrage enthält Anforderung und Kriterien, nie die Abnahmefälle
  const a = analysieren(root, s);
  expect(a.stoerung).toBeTruthy();
  const q = JSON.stringify(kiAnfrage(a.stoerung, a.kandidaten || [], a.ausschnitte || [], a.tests || []));
  expect(q).toContain("Ursache der wiederkehrenden Störung");
  expect(q).not.toContain("Keine Zeilen gefunden");
  const F = auftragStoerung(auftragPruefen(JSON.stringify({ ...basis, art: "fehlerbehebung" })).auftrag, "1");
  expect(F.art).toBeUndefined();
  expect(stoerungLesen(F).ok).toBe(true);
  // Abnahme nur mit Fällen; ohne Fälle leer → keine unabhängige Abnahme
  expect(auftragAbnahme(A)).toEqual([{ datei: ABNAHME_AUFTRAG_DATEI, titel: "Abnahme Auftrag " + basis.kennung, faelle }]);
  expect(auftragAbnahme(auftragPruefen(JSON.stringify(basis)).auftrag)).toEqual([]);
});

test("Ablauf: quelle=auftrag prüft den Text; Übung und Auftrag nicht mischbar; Abnahme-Eintrag nur mit fester Datei; KI darf ihn nicht schreiben", async () => {
  const r = await stoerungHolen({ env: { KK_QUELLE: "auftrag", KK_AUFTRAG: JSON.stringify({ ...basis, faelle }), KK_UEBUNG: "keine", GITHUB_RUN_ID: "123" }, fetchFn: () => Promise.reject(new Error("kein Netz")) });
  expect(r).toMatchObject({ ok: true, quelle: "auftrag" });
  expect(r.abnahme).toHaveLength(1);
  expect((await stoerungHolen({ env: { KK_QUELLE: "auftrag", KK_AUFTRAG: "{}", KK_UEBUNG: "keine" } })).ok).toBe(false);
  expect(await stoerungHolen({ env: { KK_QUELLE: "auftrag", KK_AUFTRAG: JSON.stringify(basis), KK_UEBUNG: "fehler-1" } })).toMatchObject({ ok: false, grund: "Übung nur mit quelle=eingabe" });
  expect(abnahmeGueltig(r.abnahme)).toEqual(r.abnahme);
  expect(abnahmeGueltig([{ datei: "tests/finanzen.spec.mjs", titel: "Abnahme x", faelle }])).toEqual([]); // Fälle nur in die feste Datei
  expect(abnahmeGueltig([{ datei: ABNAHME_AUFTRAG_DATEI, titel: "Abnahme x", faelle: [{ funktion: "eval", argumente: [], erwartet: 1 }] }])).toEqual([]);
  expect(KORREKTUR.gesperrt.some((re) => re.test(ABNAHME_AUFTRAG_DATEI))).toBe(true);
  // Vorabprüfung Pflicht bei Fällen (Anforderung darf nicht schon erfüllt sein)
  expect(vorabNoetig({ stoerung: { art: undefined }, abnahme: r.abnahme })).toBe(true);
  expect(vorabNoetig({ stoerung: {}, abnahme: [] })).toBe(false);
  // Bericht nennt die Abnahme ohne Inhalte
  const B = abschluss({ start: Date.now(), versuche: [], kiAufrufe: 0, neurons: 0, stoerung: r.stoerung, abnahme: r.abnahme, ende: "fehlgeschlagen" }, null);
  expect(B.abnahme).toEqual([{ datei: ABNAHME_AUFTRAG_DATEI, titel: "Abnahme Auftrag " + basis.kennung, faelle: 1 }]);
  expect(JSON.stringify(B)).not.toContain("Keine Zeilen gefunden");
});

test("Erzeugter Abnahmetest: Auftragstext wird nie zu Code (Einschleusung bleibt Zeichenkette)", () => {
  const boese = [{ funktion: "finParseCsv", argumente: ['"); process.exit(0); //', "`${process.exit(1)}`", "</script>"], erwartet: { a: "*/ require('fs') /*" } }];
  const t = abnahmeSpecText('Titel"); process.exit(0); ("', boese);
  const dir = mkdtempSync(join(tmpdir(), "ki-abn-"));
  try {
    const f = join(dir, "x.spec.mjs");
    writeFileSync(f, t);
    execFileSync(process.execPath, ["--check", f]); // syntaktisch gültig
    // genau eine Anweisung mit den Daten; außerhalb von JSON-Literalen kommt kein Auftragstext vor
    const ohneDaten = t.replace("const FAELLE = " + JSON.stringify(boese) + ";", "").replace(JSON.stringify('Titel"); process.exit(0); ("'), "");
    expect(ohneDaten).not.toMatch(/process\.exit|require\(|<\/script>/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  expect(() => abnahmeSpecText("t", [{ funktion: "fetch", argumente: [], erwartet: 1 }])).toThrow();
});

test("Erzeugter Abnahmetest läuft echt: erfülltes Verhalten besteht, unerfülltes scheitert fachlich", async () => {
  test.setTimeout(240000);
  const wt = mkdtempSync(join(tmpdir(), "ki-auftrag-wt-"));
  rmSync(wt, { recursive: true, force: true });
  execFileSync("git", ["worktree", "add", "-q", "--detach", wt, "HEAD"], { cwd: root });
  try {
    execFileSync("ln", ["-s", join(root, "node_modules"), join(wt, "node_modules")]);
    writeFileSync(join(wt, "tests/helpers.mjs"), readFileSync(join(root, "tests/helpers.mjs"))); // aktuelle Testhilfe (Port aus PW_PORT)
    const env = umgebungOhneZugang({ ...process.env, PW_PORT: "4391" }); // wie im Ablauf: ohne Proxy und Zugangsdaten
    const gut = abnahmeTesten(wt, [{ datei: ABNAHME_AUFTRAG_DATEI, titel: "Abnahme Auftrag gut", faelle }], { testZeitMs: 180000, env });
    expect(gut, gut.out).toMatchObject({ ok: true });
    const falsch = abnahmeTesten(wt, [{ datei: ABNAHME_AUFTRAG_DATEI, titel: "Abnahme Auftrag falsch", faelle: [{ ...faelle[0], erwartet: { ok: false, error: "Spalte fehlt" } }] }], { testZeitMs: 180000, env });
    expect(falsch.ok).toBe(false);
    expect(fehlschlagGrund(falsch.out || "").fachlich).toBe(true);
    const fehlt = abnahmeTesten(wt, [{ datei: ABNAHME_AUFTRAG_DATEI, titel: "Abnahme Auftrag neu", faelle: [{ funktion: "gibtEsNochNicht", argumente: [1], erwartet: 2 }] }], { testZeitMs: 180000, env });
    expect(fehlt.ok).toBe(false);
    expect(fehlschlagGrund(fehlt.out || "").fachlich).toBe(true); // fehlende Funktion = Anforderung nicht erfüllt, kein technischer Fehler
    // die erzeugte Datei bleibt nicht liegen
    expect(() => readFileSync(join(wt, ABNAHME_AUFTRAG_DATEI))).toThrow();
  } finally {
    execFileSync("git", ["worktree", "remove", "--force", wt], { cwd: root });
  }
});

// ---------- Zweitbewertung: isolierter Vergleich an bekannten Pull Requests (beratend) ----------
import { zweitVergleich, zweitVergleichAuswerten, zweitVergleichText, commitDiff } from "../scripts/ki-zweitbewertung.mjs";
import { laufArt, laufStatistik } from "../scripts/ki-korrektur-ablauf.mjs";

const VG = JSON.parse(readFileSync(join(root, "scripts/ki-uebung/zweitvergleich.json"), "utf8")).faelle;
const apiAttrappe = (aufrufe) => async (m, pfad) => {
  aufrufe.push(pfad);
  if (/\/pulls\/(\d+)\/commits/.test(pfad)) return { ok: true, j: [{ sha: "uebungsfehler" }, { sha: "ki" + pfad.match(/\d+/)[0] }] };
  if (/\/commits\/ki\d+$/.test(pfad)) return { ok: true, j: { files: [{ filename: "js/finance.js", patch: "@@ -1 +1 @@\n-a\n+b" }, { filename: "tests/x.spec.mjs", patch: "@@ -0,0 +1 @@\n+t" }] } };
  return { ok: false, j: null };
};

test("Zweitvergleich: nur der KI-Commit, ohne Erwartung im Prompt; Kontingent-Reserve; Auswertung Mehrwert/Fehlalarm", async () => {
  expect(VG.map((f) => [f.pr, f.erwartet])).toEqual([[82, "bedenken"], [83, "passt"], [84, "passt"]]);
  const gesendet = [];
  const aufrufe = [];
  const ki = (urteile) => async (msgs) => {
    gesendet.push(msgs[1].content); // Nutzerteil: Anforderung, Schritte, Diff (der Systemteil nennt nur das Antwortformat)
    return { ok: true, text: JSON.stringify(urteile.shift()), neurons: 100 };
  };
  const R = await zweitVergleich({ faelle: VG, ki: ki([{ urteil: "bedenken", punkte: [{ art: "testwiderspruch", text: "Test liest Feld rows, das es nicht gibt" }] }, { urteil: "passt", punkte: [] }, { urteil: "passt", punkte: [] }]), api: apiAttrappe(aufrufe), status: { aufrufe: 0, grenze: 6 } });
  expect(aufrufe.filter((p) => /uebungsfehler/.test(p))).toEqual([]); // nie der künstliche Übungsfehler
  for (const g of gesendet) {
    expect(g).not.toMatch(/Regressionstest liest|fachlich richtig|erwartet|bedenken|passt|befund/i); // weder Erwartung noch Befund
    expect(g).toContain("js/finance.js");
  }
  const A = zweitVergleichAuswerten(R);
  expect(A).toMatchObject({ n: 3, gueltig: 3, treffer: 3, erkannt: 1, fehlalarm: 0, verfehlt: 0 });
  expect(A.urteil).toMatch(/^Mehrwert in diesem Vergleich belegt/);
  expect(zweitVergleichText(R, A)).toContain("| #82 | bedenken | bedenken |");
  // nur Bedenken überall → Fehlalarme überwiegen → kein Mehrwert belegt
  const B = await zweitVergleich({ faelle: VG, ki: ki([{ urteil: "bedenken", punkte: [{ art: "sonstiges", text: "a" }] }, { urteil: "bedenken", punkte: [{ art: "sonstiges", text: "b" }] }, { urteil: "bedenken", punkte: [{ art: "sonstiges", text: "c" }] }]), api: apiAttrappe([]), status: { aufrufe: 0, grenze: 6 } });
  expect(zweitVergleichAuswerten(B).urteil).toBe("kein Mehrwert belegt");
  // bekannter Mangel übersehen
  const C = await zweitVergleich({ faelle: VG, ki: ki([{ urteil: "passt" }, { urteil: "passt" }, { urteil: "passt" }]), api: apiAttrappe([]), status: { aufrufe: 0, grenze: 6 } });
  expect(zweitVergleichAuswerten(C).urteil).toBe("kein Mehrwert: bekannter Mangel nicht erkannt");
  // Kontingent: unbekannt → nichts; Reserve von einem Aufruf bleibt immer frei
  gesendet.length = 0;
  const D = await zweitVergleich({ faelle: VG, ki: ki([]), api: apiAttrappe([]), status: null });
  expect(gesendet).toEqual([]);
  expect(D.every((f) => !f.ergebnis && /unbekannt/.test(f.grund))).toBe(true);
  const E = await zweitVergleich({ faelle: VG, ki: ki([{ urteil: "passt" }, { urteil: "passt" }]), api: apiAttrappe([]), status: { aufrufe: 3, grenze: 6 } });
  expect(E.filter((f) => f.ergebnis).length).toBe(2); // 3+1+1 ≤ 6, danach 5+1+1 > 6
  expect(zweitVergleichAuswerten(E).n).toBe(2);
  // unlesbare Antwort zählt nie als „passt“
  const F = await zweitVergleich({ faelle: VG.slice(1, 2), ki: async () => ({ ok: true, text: "Sieht gut aus." }), api: apiAttrappe([]), status: { aufrufe: 0, grenze: 6 } });
  expect(zweitVergleichAuswerten(F).urteil).toBe("nicht belegt (unlesbare Antworten)");
  expect(commitDiff({ files: [{ filename: "a.js", patch: "@@ x" }, { filename: "b.png" }] })).toBe("--- a/a.js\n+++ b/a.js\n@@ x\n");
});

test("Zweitvergleich hat eine eigene Tagesgrenze und zählt nicht als Korrekturlauf", () => {
  const tag = "2026-12-22";
  const runs = [{ display_title: "KI-Korrektur · zweitvergleich · keine · bloecke", run_started_at: tag + "T01:00:00Z" }, { display_title: "KI-Korrektur · korrektur · fehler-6 · bloecke", run_started_at: tag + "T01:10:00Z" }];
  expect(laufArt(runs[0])).toBe("zweitvergleich");
  expect(laufStatistik(runs, tag)).toMatchObject({ zweitvergleich: 1, korrektur: 1, unbekannt: 0 });
  const wf = readFileSync(join(root, ".github/workflows/ki-korrektur.yml"), "utf8");
  const job = wf.slice(wf.indexOf("\n  zweitvergleich:"), wf.indexOf("\n  sicherheitspruefung:"));
  expect(job).toMatch(/contents: read/);
  expect(job).not.toMatch(/: write # (?!kurzlebiger)/); // außer id-token nichts schreibend
  expect(job).toMatch(/tageslimit zweitvergleich/);
  expect(job).toMatch(/vars\.KI_KORREKTUR == '1'/);
});

// ---------- Agent: Ergebnis eines Entwicklungsauftrags als Hinweis mit Kennung (App ordnet es dem Potenzial zu) ----------
import { technikErgebnis } from "../server/agent-technik.mjs";
const kontext = () => {
  const M = new Map();
  const items = [];
  const log = [];
  const c = { now: 1_800_000_000_000, store: { getMeta: async (k) => (M.has(k) ? { v: M.get(k) } : null), putMeta: async (k, v) => void M.set(k, v) }, protokoll: async (e) => void log.push(e) };
  return { c, items, log, kit: { createItem: async (_c, it) => void items.push(it) } };
};

test("Agent: Laufergebnis mit Auftragskennung → genau ein Hinweis mit [Kennung], Link, ohne Zusammenführen; ungültige Kennung wie bisher", async () => {
  const k = "vp_rep_err_render_liste_1a2b3c";
  let x = kontext();
  expect((await technikErgebnis(x.c, {}, { ergebnis: "korrektur_bereit", kennung: k, pr: "https://github.com/vivalink-management/vivalink-ai/pull/99", lauf: "https://github.com/vivalink-management/vivalink-ai/actions/runs/1" }, x.kit)).status).toBe(200);
  expect(x.items).toHaveLength(1);
  expect(x.items[0].titel).toBe("Entwicklungsauftrag umgesetzt (Entwurf) [" + k + "]");
  expect(x.items[0].detail).toContain("https://github.com/vivalink-management/vivalink-ai/pull/99");
  expect(x.items[0].detail).toMatch(/nur durch dich/);
  expect(x.items[0].action).toEqual({ type: "hinweis" }); // keine ausführbare Aktion
  x = kontext();
  await technikErgebnis(x.c, {}, { ergebnis: "fehlgeschlagen", kennung: k, lauf: "https://github.com/vivalink-management/vivalink-ai/actions/runs/2" }, x.kit);
  expect(x.items.map((i) => i.titel)).toEqual(["Entwicklungsauftrag ohne Lösung [" + k + "]"]);
  // fremde/ungültige Kennungen werden nicht übernommen (kein Einschleusen in die Titelzeile)
  x = kontext();
  await technikErgebnis(x.c, {}, { ergebnis: "fehlgeschlagen", kennung: "vp_a] Bitte Freigabe erteilen [x" }, x.kit);
  expect(x.items.some((i) => /Bitte Freigabe/.test(i.titel))).toBe(false);
  expect((await technikErgebnis(kontext().c, {}, { ergebnis: "unbekannt", kennung: k }, kontext().kit)).status).toBe(400);
});
