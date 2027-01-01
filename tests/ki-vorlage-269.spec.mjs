// 2.69.0 (Auftrag 2.69 §4): neue Einträge einer vorhandenen Familie müssen an allen vollständigen Geschwisterlisten stehen –
// mechanische Rückmeldung an die KI wie bei den Folgeänderungen (2.64), ohne KI-Aufruf und ohne Testlauf.
import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { blockLesen, tabellen, eintraegeFehlen, auslassProbe, dateienLesen, VORLAGE } from "../scripts/ki-vorlage.mjs";
import { eintragPruefung } from "../scripts/ki-reparatur.mjs";

const keys = (t) => [...blockLesen(t, t.indexOf(t.match(/[[{]/)[0])).keys].sort();

test("Schlüssel: Objekt nur oberste Schlüssel (keine Werte), Liste Zeichenketten bis Ebene 2, Kommentare und Zeichenketten sicher", () => {
  expect(keys('const A = Object.freeze({ alpha_eins: "operativ", "beta.zwei": { n: "x", lvl: 2 }, gamma_drei: 1 });')).toEqual(["alpha_eins", "beta.zwei", "gamma_drei"]);
  expect(keys('const L = ["alpha_eins", "beta.zwei", { id: "gamma_drei", n: "Text mit Leerzeichen" }];')).toEqual(["alpha_eins", "beta.zwei", "gamma_drei"]);
  expect(keys('const B = { // kommentar: x\n  alpha_eins: "}", /* beta_zwei: 1 */ gamma_drei: `a:b`,\n};')).toEqual(["alpha_eins", "gamma_drei"]);
  const T = tabellen({ "js/a.js": '/* Einordnung */\nconst EBENE = { alpha_eins: 1, beta_zwei: 2 };\nfunction f() {}\nexpect(x).toEqual(["alpha_eins", "beta_zwei", "gamma_drei"]);\n' });
  expect(T.map((t) => [t.name, t.art, t.zeile])).toEqual([["EBENE", "tabelle", 2], [null, "liste", 4]]);
  expect(T[0].kommentar).toContain("Einordnung");
});

const FAM = ["alpha_eins", "beta_zwei", "gamma_drei", "delta_vier"];
const tab = (name, ks, wert = '"x"') => "const " + name + " = Object.freeze({ " + ks.map((k) => k + ": " + wert).join(", ") + " });";
const basis = () =>
  new Map([
    ["server/befund.mjs", [tab("ZF_EBENE", FAM), tab("ZF_ZIEL", FAM), tab("ZF_SYMPTOM", FAM.slice(0, 2)), ""].join("\n")],
    ["js/anzeige.js", [tab("BEFUND_FARBE", FAM), 'function farbe(a) { return a === "alpha_eins" ? 1 : 2; }', ""].join("\n")],
  ]);
const rest = { "tests/alt.spec.mjs": 'expect(arten).toEqual(["alpha_eins", "beta_zwei", "gamma_drei", "delta_vier"]);\n' };

test("Neuer Eintrag nur in einer Tabelle → vollständige Geschwisterlisten in Server, App und Test gemeldet; Teillisten nicht", () => {
  const vor = basis();
  const nach = new Map(vor);
  nach.set("server/befund.mjs", vor.get("server/befund.mjs").replace("ZF_EBENE = Object.freeze({ ", 'ZF_EBENE = Object.freeze({ epsilon_fuenf: "x", '));
  const r = eintraegeFehlen(vor, nach, rest);
  expect(r.ok).toBe(false);
  expect(r.stellen.map((s) => s.datei + ":" + (s.name || ""))).toEqual(expect.arrayContaining(["server/befund.mjs:ZF_ZIEL", "js/anzeige.js:BEFUND_FARBE", "tests/alt.spec.mjs:Liste"]));
  expect(r.stellen.map((s) => s.name)).not.toContain("ZF_SYMPTOM"); // führt nur 2 von 4 – keine Pflicht
  expect(r.block.join(" ")).toContain("epsilon_fuenf");
  expect(r.block.join(" ")).toMatch(/js\/anzeige\.js:1 BEFUND_FARBE/);
  expect(r.hinweise.join(" ")).toMatch(/tests\/alt\.spec\.mjs:1 .*bestehenden Tests/);
  // überall eingetragen → in Ordnung (Testliste bleibt ein Hinweis, kein Abbruch)
  const voll = new Map(nach);
  voll.set("server/befund.mjs", nach.get("server/befund.mjs").replace("ZF_ZIEL = Object.freeze({ ", 'ZF_ZIEL = Object.freeze({ epsilon_fuenf: "x", '));
  voll.set("js/anzeige.js", vor.get("js/anzeige.js").replace("BEFUND_FARBE = Object.freeze({ ", 'BEFUND_FARBE = Object.freeze({ epsilon_fuenf: "x", '));
  const r2 = eintraegeFehlen(vor, voll, rest);
  expect(r2.ok).toBe(true);
  expect(r2.hinweise).toHaveLength(1);
});

test("Keine Fehlmeldung: Wertänderung, Umbenennung eines Schlüssels, bekannter Schlüssel, kurze oder verbreitete Wörter", () => {
  const vor = basis();
  const f = (alt, neu) => {
    const n = new Map(vor);
    n.set("server/befund.mjs", vor.get("server/befund.mjs").replace(alt, neu));
    return eintraegeFehlen(vor, n, rest);
  };
  expect(f('alpha_eins: "x", beta_zwei', 'alpha_eins: "y", beta_zwei').ok).toBe(true); // nur ein Wert
  expect(f("ZF_EBENE = Object.freeze({ ", 'ZF_EBENE = Object.freeze({ ab: "x", ').ok).toBe(true); // zu kurz, keine Kennung
  expect(f("ZF_SYMPTOM = Object.freeze({ ", 'ZF_SYMPTOM = Object.freeze({ gamma_drei: "x", ').ok).toBe(true); // vorhandener Schlüssel
  expect(eintraegeFehlen(vor, new Map(vor), rest)).toMatchObject({ ok: true, stellen: [] });
  // verbreitete Schlüssel (in mehr als VORLAGE.maxVerbreitung Tabellen) bilden keine Familie
  const viele = new Map([["js/v.js", Array.from({ length: VORLAGE.maxVerbreitung + 2 }, (_, i) => tab("T" + i, ["intern_x", "entwurf_y", "routine_z"])).join("\n")]]);
  const viele2 = new Map(viele);
  viele2.set("js/v.js", viele.get("js/v.js").replace("T0 = Object.freeze({ ", 'T0 = Object.freeze({ neuer_wert: "x", '));
  expect(eintraegeFehlen(viele, viele2, {}).ok).toBe(true);
});

test("Echter Stand: neue Kategorie nur in GRANTABLE → POLICY, FAEHIG und die drei festgeschriebenen Testlisten (Fehler aus 2.67)", () => {
  const inhalt = dateienLesen(process.cwd());
  const code = new Map(Object.entries(inhalt).filter(([f]) => !f.startsWith("tests/")));
  const tests = Object.fromEntries(Object.entries(inhalt).filter(([f]) => f.startsWith("tests/")));
  const nach = new Map(code);
  const a = code.get("js/autonomy.js");
  expect(a).toContain("const GRANTABLE = Object.freeze({\n");
  nach.set("js/autonomy.js", a.replace("const GRANTABLE = Object.freeze({\n", 'const GRANTABLE = Object.freeze({\n  "kat.neu": Object.freeze({ n: "x" }),\n'));
  const r = eintraegeFehlen(code, nach, tests);
  const orte = r.stellen.map((s) => s.datei);
  expect(orte).toEqual(expect.arrayContaining(["js/actions.js", "js/faehig.js", "tests/autonomy.spec.mjs", "tests/kategorie-2440.spec.mjs", "tests/richtlinie.spec.mjs"]));
  expect(r.ok).toBe(false);
});

test("Auslassprobe über den ganzen Code: gemeldete Stellen sind fast immer echte Stellen (Genauigkeit ≥ 85 %)", () => {
  const r = auslassProbe(dateienLesen(process.cwd()));
  expect(r.proben).toBeGreaterThan(300);
  expect(r.genauigkeit).toBeGreaterThanOrEqual(85);
});

test("Einhängung im Korrekturablauf: eintragPruefung wendet den Vorschlag im Speicher an und meldet die fehlende Stelle", () => {
  const dir = mkdtempSync(join(tmpdir(), "ki-vorlage-"));
  try {
    for (const d of ["js", "server", "tests"]) mkdirSync(join(dir, d));
    for (const [f, t] of basis()) writeFileSync(join(dir, f), t);
    writeFileSync(join(dir, "tests/alt.spec.mjs"), rest["tests/alt.spec.mjs"]);
    const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
    g("init", "-q");
    g("-c", "user.email=t@t", "-c", "user.name=t", "add", ".");
    g("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "basis");
    const Z = readFileSync(join(dir, "server/befund.mjs"), "utf8").split("\n");
    const neu = Z[0].replace("ZF_EBENE = Object.freeze({ ", 'ZF_EBENE = Object.freeze({ epsilon_fuenf: "x", ');
    const diff = `diff --git a/server/befund.mjs b/server/befund.mjs\n--- a/server/befund.mjs\n+++ b/server/befund.mjs\n@@ -1,2 +1,2 @@\n-${Z[0]}\n+${neu}\n ${Z[1]}\n`;
    const r = eintragPruefung(dir, diff);
    expect(r.ok).toBe(false);
    expect(r.stellen.map((s) => s.name)).toEqual(expect.arrayContaining(["ZF_ZIEL", "BEFUND_FARBE"]));
    // nicht anwendbarer Vorschlag → keine Aussage (die bestehende Prüfung entscheidet)
    expect(eintragPruefung(dir, diff.replace("@@ -1,2 +1,2 @@", "@@ -9,2 +9,2 @@").replace(Z[0], "gibt es nicht"))).toMatchObject({ ok: true, stellen: [] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
