// Agent 1.16.0 (App 2.52.0): Arbeit bei ausgeschalteten Geräten nach docs/PRUEFUNG-2.51.md §2 – Wochen-Vorbericht,
// Fristenwächter, Maßnahmen-Rückblick (KI zuerst, nicht wiederholt), Meetup-Vorlauf ohne Doppelauftrag, Marketing-Lücke,
// Kennzahlen veraltet. Nur Felder der freigegebenen Zusammenfassung v2, nur künstliche Daten (Musterstadt, example.invalid),
// D1 als SQLite, Netz als Attrappe. Kein Aufruf an Cloudflare oder einen anderen echten Dienst.
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, sha256hex, AGENT_VERSION, istVerboten, LIMITS } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { auftragStore, readOnlyPostfach } from "../server/agent-auftrag-store.mjs";
import { GRENZEN, OPTIONEN, massnahmenZustand } from "../server/agent-auftrag.mjs";
import { wochenVorbericht, kalenderwoche, vorberichtEingabe, AUSSAGE_ARTEN, VORBERICHT } from "../server/agent-vorbericht.mjs";
import * as ZF from "../server/zusammenfassung.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

test.describe.configure({ mode: "parallel" });
const VID = "c".repeat(32),
  TOK = "d".repeat(64);
const T0 = Date.UTC(2026, 11, 3, 5, 0, 0); // Donnerstag, 03.12.2026 (KW 49)
const H = 3600e3,
  D = 864e5;
const ENV = { APP_URL: "https://app.test/", SYNC_URL: "https://sync.test", KI_URL: "https://ki.test", ALLOWED_ORIGIN: "https://vivalink-management.github.io", INTEGRATIONSTEST_AUS: "1" };
const KI_JSON = JSON.stringify({
  zusammenfassung: "Annahme-basierte Einordnung (künstlich): Mehrere Maßnahmen wurden als unwirksam bewertet. Ohne vorab festgelegte Messgröße lässt sich nicht unterscheiden, ob die Maßnahme oder ihre Umsetzung nicht gewirkt hat.",
  befunde: ["Messgröße je Maßnahme fehlt (zu prüfen)", "Unwirksame Maßnahmen nicht wiederholen"],
  vorschlaege: [{ titel: "Je Maßnahme eine Messgröße festlegen", begruendung: "geringer Aufwand, 0 €" }],
});

function fakeNet(z) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, body: init.body || null });
    const pages = {
      "https://app.test/js/core.js": () => [200, 'const APP_VERSION = "2.52.0";'],
      "https://app.test/sw.js": () => [200, 'const VERSION = "2.52.0";'],
      "https://app.test/index.html": () => [200, '<script src="js/app.js?v=2.52.0"></script>'],
      "https://sync.test/v1/health": () => [200, '{"ok":true,"service":"vivalink-sync"}'],
      "https://ki.test/v1/ki/status": () => [200, JSON.stringify({ ok: true, service: "vivalink-ki", agentModus: true, version: "1.5.0" })],
    };
    if (url === "https://ki.test/v1/ki/agent") {
      const b = JSON.parse(init.body);
      const h = await sha256hex(JSON.stringify(b.messages));
      const r = await z.nachweis(b.nonce, h);
      if (r.status !== 200) return new Response(JSON.stringify({ error: "agent unreachable" }), { status: 502 });
      return new Response(JSON.stringify({ text: typeof z.text === "function" ? z.text(b) : z.text || "OK", model: "test-modell" }), { status: 200 });
    }
    const p = pages[url];
    const [status, body] = p ? p() : [404, ""];
    return new Response(body, { status });
  };
  f.calls = calls;
  return f;
}
async function setup(z = {}, env0 = ENV) {
  const env = { AGENT_OWNER: await sha256hex("agent:" + VID), ...env0 };
  const syncDb = sqliteD1();
  const vs = d1Store(syncDb);
  await vs.put("v:" + VID, { th: await sha256hex(TOK), version: 1, blob: "{}" });
  const agentDb = sqliteD1();
  const net = fakeNet(z);
  const deps = { store: agentStore(agentDb), vaultStore: readOnlyVault(syncDb), auftraege: auftragStore(agentDb), postfach: readOnlyPostfach(syncDb), env, fetch: net, connectors: {} };
  let jetzt = T0;
  z.nachweis = (nonce, h) => handleAgent({ method: "POST", path: "/v1/agent/ki-nachweis", auth: null, body: JSON.stringify({ nonce, h }), client: "9.9.9.9", now: jetzt }, deps);
  const cron = (now) => ((jetzt = now), runCron(deps, { now }));
  const call = (what, body = {}, { now = T0 } = {}) => ((jetzt = now), handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) })));
  const alle = () => deps.auftraege.liste({ limit: 300 });
  const items = (statuses = ["offen"]) => deps.store.listItems({ statuses, limit: 200 });
  return { deps, call, alle, items, net, cron, z };
}
// künstliche Zusammenfassung (nur Kategorien, Zahlen, Daten – Titel passen in kein Feld)
const zfBasis = (over = {}) => ({
  v: 2,
  epoche: 0,
  phase: "store",
  ziele: ["meetup"],
  schwerpunkte: [{ thema: "meetup", rang: 1, selbst: false }],
  aufgaben: [{ kategorie: "app", offen: 2, ueberfaellig: 0, naechsteFrist: "2026-12-20" }],
  fristen: [],
  zaehler: { aufgabenOffen: 2, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 },
  kennzahlen: { registrierungenEcht: 3, aktiveNutzer: 2, meetupAnmeldungen: 1, stand: "2026-12-03", trend: "gleich" },
  marketing: { ziel: "bekanntheit", entwuerfeGeplant14: 2, veroeffentlicht30: 3 },
  massnahmen: { wirksam: 1, unwirksam: 0, offen: 0, ohneBewertung: 0 },
  region: { name: "Musterstadt", bestaetigt: true },
  aktualitaet: { kennzahlen: "2026-12-03", aufgaben: "2026-12-03" },
  ...over,
});
async function zfSetzen(S, z, t) {
  await ZF.zfFreigeben(S.deps.store, "test", t - 2000, true);
  const r = await ZF.zfSpeichern(S.deps.store, { ...z, erstellt: t - 1000 }, t, true);
  expect(r.ok).toBe(true);
}
const oberste = async (S, typ) => (await S.alle()).filter((a) => a.typ === typ && a.ausfuehrer === "agent" && !a.eltern);
const wache = async (S, re, st) => (await S.items(st)).filter((i) => re.test(i.idem));

test("1.16.0 Version und Kalenderwoche (ISO, Montag–Sonntag, Jahreswechsel)", () => {
  expect(AGENT_VERSION).toBe("1.21.0");
  expect(kalenderwoche("2026-12-03")).toBe("2026-W49");
  expect(kalenderwoche("2026-12-06")).toBe("2026-W49"); // Sonntag
  expect(kalenderwoche("2026-12-07")).toBe("2026-W50"); // Montag
  expect(kalenderwoche("2026-12-18")).toBe("2026-W51");
  expect(kalenderwoche("2026-01-01")).toBe("2026-W01");
  expect(kalenderwoche("2026-12-31")).toBe("2026-W53");
  expect(kalenderwoche("2027-01-01")).toBe("2026-W53");
  expect(kalenderwoche("2027-01-04")).toBe("2027-W01");
  expect(kalenderwoche("2024-12-30")).toBe("2025-W01");
});

test("1.16.0 Wochen-Vorbericht: Tempo, Fristen-Ballung, Trendwarnung, Maßnahmen, Marketing-Lücke, Meetup ohne Ort, Aktualität – jede Aussage gekennzeichnet", () => {
  const fr = [
    { kategorie: "finanzen", datum: "2026-12-05", prioritaet: "hoch" },
    { kategorie: "recht", datum: "2026-12-05", prioritaet: "hoch" },
    { kategorie: "app", datum: "2026-12-05", prioritaet: "mittel" },
    { kategorie: "meetup", datum: "2026-12-08", prioritaet: "hoch" },
    { kategorie: "marketing", datum: "2026-12-15", prioritaet: "niedrig" }, // außerhalb von 7 Tagen
  ];
  const z = {
    ...zfBasis({
      fristen: fr,
      zaehler: { aufgabenOffen: 9, aufgabenUeberfaellig: 2, entwuerfeOffen: 1, entscheidungenOffen: 0 },
      kennzahlen: { registrierungenEcht: 12, aktiveNutzer: 5, meetupAnmeldungen: null, stand: "2026-11-28", trend: "fallend" },
      marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 0, veroeffentlicht30: 4 },
      massnahmen: { wirksam: 1, unwirksam: 3, offen: 2, ohneBewertung: 2 },
      meetup: { datum: "2026-12-13", ortBekannt: false },
      aktualitaet: { kennzahlen: "2026-11-28", aufgaben: "2026-12-03" },
    }),
    erstellt: T0 - 1000,
    veraltet: false,
  };
  const B = wochenVorbericht(z, "2026-12-03", T0);
  expect(B.woche).toBe("2026-W49");
  expect(B.tempo).toEqual({ faellig7: 4, offen: 9, ueberfaellig: 2, einschaetzung: "kritisch" });
  expect(B.fristen.hoch7).toBe(3);
  expect(B.fristen.geballt).toBe(true);
  expect(B.fristen.ballung).toEqual([{ datum: "2026-12-05", n: 3, hoch: 2, kategorien: ["app", "finanzen", "recht"] }]);
  expect(B.trend.richtung).toBe("fallend");
  expect(B.trend.warnungen).toEqual([{ kennzahl: "registrierungenEcht", wert: 12 }, { kennzahl: "aktiveNutzer", wert: 5 }]); // unbekannte Kennzahl → keine Warnung
  expect(B.massnahmen).toMatchObject({ unwirksam: 3, wirksam: 1, ohneBewertung: 2, ueberpruefen: true });
  expect(B.marketing.luecke).toBe(true);
  expect(B.meetup).toEqual({ datum: "2026-12-13", tage: 10, ortBekannt: false, ohneOrt: true });
  expect(B.aktualitaet).toMatchObject({ kennzahlenTage: 5, aufgabenTage: 0, veraltet: ["kennzahlen"] });
  // Kennzeichnung: jede Aussage fakt | schluss | prognose, alle drei kommen vor
  expect(B.aussagen.length).toBeGreaterThan(10);
  for (const a of B.aussagen) {
    expect(AUSSAGE_ARTEN).toContain(a.art);
    expect(typeof a.t).toBe("string");
    expect(a.t).not.toMatch(/Musterstadt/); // nicht einmal der Ortsname der Startregion
  }
  expect(new Set(B.aussagen.map((a) => a.art))).toEqual(new Set(["fakt", "schluss", "prognose"]));
  const th = (t, art) => B.aussagen.filter((a) => a.thema === t && a.art === art);
  expect(th("tempo", "schluss")[0].t).toMatch(/kritisch/);
  expect(th("tempo", "prognose")[0].t).toMatch(/bis zu 6 Aufgabe/);
  expect(th("trend", "schluss").length).toBe(2);
  expect(th("trend", "prognose")[0].t).toMatch(/Größe ist unbekannt/);
  expect(th("marketing", "schluss")[0].t).toMatch(/Marketing-Lücke/);
  expect(th("meetup", "schluss")[0].t).toMatch(/10 Tag\(en\) ohne Ort/);
  expect(th("aktualitaet", "schluss")[0].t).toMatch(/kennzahlen/);
  // ruhige Woche: im Plan, keine Ballung, keine Warnung, keine Prognose zum Tempo
  const R = wochenVorbericht({ ...zfBasis(), erstellt: T0, veraltet: false }, "2026-12-03", T0);
  expect(R.tempo.einschaetzung).toBe("im_plan");
  expect(R.fristen.geballt).toBe(false);
  expect(R.trend.warnungen).toEqual([]);
  expect(R.marketing.luecke).toBe(false);
  expect(R.meetup).toBe(null);
  expect(R.aussagen.filter((a) => a.art === "prognose")).toEqual([]);
  // veraltete oder fehlende Zusammenfassung: keine Aussage
  expect(wochenVorbericht({ ...zfBasis(), veraltet: true }, "2026-12-03")).toBe(null);
  expect(wochenVorbericht(null, "2026-12-03")).toBe(null);
  // Eingabe-Prüfsumme unabhängig von Erstellzeit und Ortsname, abhängig vom Inhalt
  expect(vorberichtEingabe({ ...zfBasis(), erstellt: 1 })).toBe(vorberichtEingabe({ ...zfBasis({ region: { name: "Beispielort", bestaetigt: true } }), erstellt: 2 }));
  expect(vorberichtEingabe(zfBasis())).not.toBe(vorberichtEingabe(zfBasis({ zaehler: { aufgabenOffen: 3, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 } })));
});

test("1.16.0/1.20.0 Vorbericht je Kalenderwoche, innerhalb der Woche nur bei wesentlicher Änderung und höchstens einmal je Tag neu, abrufbar über die Auftragsübersicht; ohne Zusammenfassung oder bei Not-Aus nichts", async () => {
  const S = await setup({ text: KI_JSON });
  // ohne Freigabe/Zusammenfassung: kein Vorbericht
  await S.cron(T0 - 10 * 60e3);
  expect((await S.call("auftraege", {}, { now: T0 - 5 * 60e3 })).j.vorbericht).toBe(null);
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0 + 60e3);
  const v1 = (await S.call("auftraege", {}, { now: T0 + 2 * 60e3 })).j.vorbericht;
  expect(v1).toMatchObject({ v: VORBERICHT.version, woche: "2026-W49", tag: "2026-12-03", erstellt: T0 + 60e3 });
  expect(v1.zustand).toBe("2026-W49:" + v1.eingabe);
  // weitere Läufe derselben Woche: nicht neu geschrieben
  await S.cron(T0 + 20 * 60e3);
  await S.cron(T0 + 1 * D + 60e3);
  let v = (await S.call("auftraege", {}, { now: T0 + D + 2 * 60e3 })).j.vorbericht;
  expect(v.erstellt).toBe(T0 + 60e3);
  expect(v.neuereEingabe).toBeUndefined();
  // (1.20.0) wesentliche Änderung am Erstellungstag selbst: nur vermerkt – höchstens einmal je Tag
  const wesentlich = { zaehler: { aufgabenOffen: 5, aufgabenUeberfaellig: 1, entwuerfeOffen: 0, entscheidungenOffen: 0 } };
  const S2 = await setup({ text: KI_JSON });
  await zfSetzen(S2, zfBasis(), T0);
  await S2.cron(T0 + 60e3);
  await zfSetzen(S2, zfBasis(wesentlich), T0 + 30 * 60e3);
  await S2.cron(T0 + 31 * 60e3);
  await S2.cron(T0 + 50 * 60e3);
  let w = (await S2.call("auftraege", {}, { now: T0 + 51 * 60e3 })).j.vorbericht;
  expect(w.erstellt).toBe(T0 + 60e3);
  expect(w.neuereEingabe).toBe(true);
  expect(w.tempo.ueberfaellig).toBe(0);
  // (1.20.0) geänderte Eingabe ohne wesentliche Änderung (nur ein anderer Zählerstand, gleiche Aussagen und Einschätzung)
  // an einem späteren Tag: nur vermerkt, nicht neu erstellt
  await zfSetzen(S, zfBasis({ zaehler: { aufgabenOffen: 3, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 } }), T0 + 2 * D);
  await S.cron(T0 + 2 * D + 60e3);
  await S.cron(T0 + 2 * D + 20 * 60e3);
  v = (await S.call("auftraege", {}, { now: T0 + 2 * D + 30 * 60e3 })).j.vorbericht;
  expect(v.erstellt).toBe(T0 + 60e3);
  expect(v.neuereEingabe).toBe(true);
  expect(v.tempo.offen).toBe(2);
  expect(v.aktualisiert).toBeUndefined();
  // (1.20.0) wesentliche Änderung (Tempo „angespannt“, neue Aussage) an einem späteren Tag derselben Woche: genau einmal neu,
  // als Aktualisierung gekennzeichnet, ursprüngliche Erstellzeit bleibt erhalten
  await zfSetzen(S, zfBasis(wesentlich), T0 + 2 * D + 40 * 60e3);
  await S.cron(T0 + 2 * D + 41 * 60e3);
  await S.cron(T0 + 2 * D + 60 * 60e3);
  v = (await S.call("auftraege", {}, { now: T0 + 2 * D + 61 * 60e3 })).j.vorbericht;
  expect(v).toMatchObject({ woche: "2026-W49", tag: "2026-12-05", erstellt: T0 + 2 * D + 41 * 60e3, ersterstellt: T0 + 60e3, aktualisiert: 1 });
  expect(v.tempo).toMatchObject({ ueberfaellig: 1, einschaetzung: "angespannt" });
  expect(v.neuereEingabe).toBeUndefined();
  // (1.20.0) am selben Tag eine weitere wesentliche Änderung: nicht ein zweites Mal neu
  await zfSetzen(S, zfBasis({ zaehler: { aufgabenOffen: 6, aufgabenUeberfaellig: 3, entwuerfeOffen: 0, entscheidungenOffen: 0 } }), T0 + 2 * D + 2 * H);
  await S.cron(T0 + 2 * D + 2 * H + 60e3);
  v = (await S.call("auftraege", {}, { now: T0 + 2 * D + 2 * H + 2 * 60e3 })).j.vorbericht;
  expect(v.erstellt).toBe(T0 + 2 * D + 41 * 60e3);
  expect(v.aktualisiert).toBe(1);
  expect(v.neuereEingabe).toBe(true);
  expect(v.tempo.ueberfaellig).toBe(1);
  // neue Woche (Montag 07.12.): genau ein neuer Vorbericht mit der neuen Eingabe
  await zfSetzen(S, zfBasis({ zaehler: { aufgabenOffen: 5, aufgabenUeberfaellig: 1, entwuerfeOffen: 0, entscheidungenOffen: 0 } }), T0 + 4 * D);
  await S.cron(T0 + 4 * D + 60e3);
  await S.cron(T0 + 4 * D + 20 * 60e3);
  v = (await S.call("auftraege", {}, { now: T0 + 4 * D + 30 * 60e3 })).j.vorbericht;
  expect(v.woche).toBe("2026-W50");
  expect(v.erstellt).toBe(T0 + 4 * D + 60e3);
  expect(v.tempo.ueberfaellig).toBe(1);
  const log = (await S.call("protokoll", { seit: 0, max: 500 }, { now: T0 + 4 * D + 31 * 60e3 })).j.eintraege.filter((e) => e.art === "vorbericht");
  expect(log.map((e) => e.was)).toEqual(["Wochen-Vorbericht erstellt", "Wochen-Vorbericht aktualisiert (wesentliche Änderung)", "Wochen-Vorbericht erstellt"]); // KW 49, eine Aktualisierung, KW 50 – keine Scheinaktivität
  // der Vorbericht legt weder Aufträge an noch zählt er als erledigte Arbeit
  expect((await S.alle()).filter((a) => /vorbericht/i.test(a.typ + a.schluessel))).toEqual([]);
  // Not-Aus der Aufträge: kein Vorbericht
  const N = await setup({}, { ...ENV, AUFTRAEGE_AUS: "1" });
  await zfSetzen(N, zfBasis(), T0);
  await N.cron(T0 + 60e3);
  expect((await N.call("auftraege", {}, { now: T0 + 2 * 60e3 })).j.vorbericht).toBe(null);
  expect(await wache(N, /^wache:/)).toEqual([]);
});

test("1.16.0 Fristenwächter: Priorität hoch in ≤ 2 Tagen oder überfällig → ein Hinweis je (Kategorie, Datum), nie ein zweiter, schließt sich", async () => {
  const S = await setup();
  const fr = [
    { kategorie: "finanzen", datum: "2026-12-05", prioritaet: "hoch" }, // in 2 Tagen
    { kategorie: "finanzen", datum: "2026-12-05", prioritaet: "hoch" }, // gleiche (Kategorie, Datum) → derselbe Hinweis
    { kategorie: "recht", datum: "2026-12-02", prioritaet: "hoch" }, // überfällig
    { kategorie: "app", datum: "2026-12-04", prioritaet: "mittel" }, // nicht hoch
    { kategorie: "meetup", datum: "2026-12-06", prioritaet: "hoch" }, // in 3 Tagen
  ];
  await zfSetzen(S, zfBasis({ fristen: fr }), T0);
  await S.cron(T0 + 60e3);
  let W = await wache(S, /^wache:frist:/);
  expect(W.map((i) => i.idem).sort()).toEqual(["wache:frist:finanzen:2026-12-05", "wache:frist:recht:2026-12-02"]);
  const fin = W.find((i) => i.idem.includes("finanzen"));
  expect(fin.titel).toBe("Frist mit Priorität hoch: Kategorie „finanzen“, 2026-12-05 – fällig in 2 Tag(en) (2 Fristen)");
  expect(fin.action).toEqual({ type: "hinweis", args: null });
  expect(W.find((i) => i.idem.includes("recht")).titel).toMatch(/überfällig seit 1 Tag/);
  // weitere Läufe: kein zweiter Hinweis
  await S.cron(T0 + 20 * 60e3);
  await S.cron(T0 + 40 * 60e3);
  expect((await wache(S, /^wache:frist:/, ["offen", "erledigt"])).length).toBe(2);
  // nächster Tag: Meetup-Frist rückt auf 2 Tage → genau ein neuer Hinweis
  await zfSetzen(S, zfBasis({ fristen: fr }), T0 + D);
  await S.cron(T0 + D + 60e3);
  W = await wache(S, /^wache:frist:/);
  expect(W.map((i) => i.idem).sort()).toEqual(["wache:frist:finanzen:2026-12-05", "wache:frist:meetup:2026-12-06", "wache:frist:recht:2026-12-02"]);
  // Gründer erledigt den Finanz-Hinweis selbst → kein zweiter Hinweis für dieselbe Frist
  expect(await S.deps.store.setStatus(fin.id, "offen", "erledigt", { grund: "vom Gründer erledigt" }, T0 + D + 2 * 60e3)).toBeTruthy();
  await S.cron(T0 + D + 20 * 60e3);
  expect((await wache(S, /^wache:frist:finanzen/, ["offen", "erledigt"])).length).toBe(1);
  // Recht-Frist steht nicht mehr in der Zusammenfassung → Hinweis schließt sich; Meetup-Frist wird auf „mittel“ gesenkt → schließt sich
  await zfSetzen(S, zfBasis({ fristen: [fr[0], { ...fr[4], prioritaet: "mittel" }] }), T0 + D + H);
  await S.cron(T0 + D + H + 60e3);
  expect((await wache(S, /^wache:frist:/)).map((i) => i.idem)).toEqual([]);
  const zu = (await wache(S, /^wache:frist:(recht|meetup)/, ["erledigt"])).map((i) => i.idem).sort();
  expect(zu).toEqual(["wache:frist:meetup:2026-12-06", "wache:frist:recht:2026-12-02"]);
  // taucht die Recht-Frist wieder auf, entsteht kein zweiter Hinweis
  await zfSetzen(S, zfBasis({ fristen: [fr[2]] }), T0 + D + 2 * H);
  await S.cron(T0 + D + 2 * H + 60e3);
  expect((await wache(S, /^wache:frist:recht/, ["offen", "erledigt"])).length).toBe(1);
  // veraltete Zusammenfassung: nichts wird angelegt oder geschlossen
  const V = await setup();
  await zfSetzen(V, zfBasis({ fristen: fr }), T0 - 4 * D);
  await V.cron(T0 + 60e3);
  expect(await wache(V, /^wache:/)).toEqual([]);
});

test("1.16.0 Maßnahmen-Rückblick: KI zuerst (kein Claude), Tagesgrenze unverändert, kein zweiter Rückblick für denselben Stand", async () => {
  expect(GRENZEN.kiJeTag).toBe(12);
  expect(LIMITS.newItemsPerDay).toBe(100);
  const S = await setup({ text: KI_JSON });
  const z = zfBasis({ phase: "meetups", massnahmen: { wirksam: 0, unwirksam: 3, offen: 0, ohneBewertung: 0 } });
  await zfSetzen(S, z, T0);
  await S.cron(T0 + 60e3);
  let A = (await oberste(S, "zf_befund")).filter((a) => a.ausloeser.befund === "massnahmen_unwirksam");
  expect(A.length).toBe(1);
  expect(A[0].zustand).toBe("massnahmen:0/3/0/0");
  expect(A[0].zustand).toBe(massnahmenZustand(z));
  for (let i = 1; i <= 12; i++) await S.cron(T0 + i * 20 * 60e3);
  A = (await oberste(S, "zf_befund")).filter((a) => a.ausloeser.befund === "massnahmen_unwirksam");
  expect(A.length).toBe(1);
  const schritt = A[0].plan.find((x) => x.werkzeug === "claude.analyse");
  expect(schritt.status).toBe("erledigt");
  expect(schritt.nachweis).toMatch(/eigenen KI-Workers/);
  expect((await S.alle()).filter((x) => x.ausfuehrer === "claude")).toEqual([]); // kein Claude-Auftrag
  expect(A[0].status).toBe("erfolgreich");
  // nächster Monat, gleicher Stand der Maßnahmen → kein neuer Rückblick (vor 1.16.0: monatlich erneut)
  for (const t of [T0 + 31 * D, T0 + 45 * D]) {
    await zfSetzen(S, z, t);
    await S.cron(t + 60e3);
  }
  expect((await oberste(S, "zf_befund")).filter((a) => a.ausloeser.befund === "massnahmen_unwirksam").length).toBe(1);
  // veränderter Stand → neuer Rückblick
  await zfSetzen(S, zfBasis({ phase: "meetups", massnahmen: { wirksam: 1, unwirksam: 4, offen: 0, ohneBewertung: 0 } }), T0 + 46 * D);
  await S.cron(T0 + 46 * D + 60e3);
  const B = (await oberste(S, "zf_befund")).filter((a) => a.ausloeser.befund === "massnahmen_unwirksam");
  expect(B.length).toBe(2);
  expect(B.map((a) => a.zustand).sort()).toEqual(["massnahmen:0/3/0/0", "massnahmen:1/4/0/0"]);
});

test("1.16.0 Meetup-Vorlauf: frisches Rechercheergebnis zuerst, sonst genau ein Rechercheauftrag – kein Doppelauftrag, solange einer läuft", async () => {
  const z = zfBasis({ meetup: { datum: "2026-12-13", ortBekannt: false } }); // in 10 Tagen, Ort offen
  // a) frisches gemeinsames Wissen (≤ 30 Tage) → wiederverwendet, keine neue Recherche, kein KI-Aufruf dafür
  const S = await setup({ text: KI_JSON });
  const w = { schluessel: "wissen:meetup_ort:musterstadt", art: "meetup_ort", region: "Musterstadt", auftrag: "a".repeat(24), at: T0 - 5 * D, extern: true, quelle: "recherche", zusammenfassung: "Künstliches Rechercheergebnis: zwei öffentliche Räume in Musterstadt, Bedingungen unbekannt und zu erfragen.", befunde: ["Raum A (künstlich)"], vorschlaege: [], quellen: ["https://example.invalid/raum"] };
  await S.deps.store.putMeta(w.schluessel, w, T0 + 100 * D);
  await zfSetzen(S, z, T0);
  for (let i = 0; i < 6; i++) await S.cron(T0 + 60e3 + i * 20 * 60e3);
  const M = (await oberste(S, "zf_befund")).filter((a) => a.ausloeser.befund === "meetup_ohne_ort");
  expect(M.length).toBe(1);
  const r = M[0].plan.find((x) => x.werkzeug === "claude.recherche");
  expect(r.status).toBe("erledigt");
  expect(r.ergebnis).toMatch(/wiederverwendet/);
  expect((await S.alle()).filter((x) => x.ausfuehrer === "claude")).toEqual([]);
  expect(S.net.calls.filter((c) => c.url === "https://ki.test/v1/ki/agent" && /Meetup in/.test(c.body || ""))).toEqual([]);
  // b) kein frisches Wissen (älter als 30 Tage), eigene Recherche nicht freigegeben → genau ein Rechercheauftrag (Claude als
  //    Rückfall, weil belegte Quellen nötig sind); Wochenwechsel, während er läuft (Sonntag → Montag): kein zweiter Auftrag
  const S2 = await setup({ text: KI_JSON });
  const t1 = T0 + 3 * D; // Sonntag 06.12.
  await S2.deps.store.putMeta(w.schluessel, { ...w, at: t1 - 31 * D }, t1 + 100 * D);
  await zfSetzen(S2, z, t1);
  for (let i = 0; i < 6; i++) await S2.cron(t1 + 60e3 + i * 20 * 60e3);
  await zfSetzen(S2, z, t1 + D); // Montag 07.12. – neuer Wochenzustand, Auftrag läuft noch
  for (let i = 0; i < 6; i++) await S2.cron(t1 + D + 60e3 + i * 20 * 60e3);
  const M2 = (await oberste(S2, "zf_befund")).filter((a) => a.ausloeser.befund === "meetup_ohne_ort");
  expect(M2.length).toBe(1);
  expect(M2[0].plan[0]).toMatchObject({ werkzeug: "claude.recherche", status: "delegiert" });
  expect(M2[0].plan[0].kiVersuch).toMatch(/belegten Quellen/); // KI zuerst geprüft, ehrlich begründeter Rückfall
  const C = (await S2.alle()).filter((x) => x.ausfuehrer === "claude" && x.claude && x.claude.art === "meetup_ort");
  expect(C.length).toBe(1);
  // c) Meetup weiter als 14 Tage entfernt → kein Vorlauf
  const S3 = await setup();
  await zfSetzen(S3, zfBasis({ meetup: { datum: "2026-12-20", ortBekannt: false } }), T0);
  await S3.cron(T0 + 60e3);
  expect((await oberste(S3, "zf_befund")).filter((a) => a.ausloeser.befund === "meetup_ohne_ort")).toEqual([]);
});

test("1.16.0 Marketing-Lücke: Hinweis mit Optionen, nicht wiederholt bei gleichem Zustand, neu nach Behebung; entfällt, wenn der Marketing-Stillstand sie abdeckt", async () => {
  expect(OPTIONEN.marketing_luecke.length).toBe(3);
  for (const o of OPTIONEN.marketing_luecke) expect(o.kosten).toBe("0 €");
  const S = await setup();
  const luecke = { ziel: "meetup_teilnahme", entwuerfeGeplant14: 0, veroeffentlicht30: 2 };
  await zfSetzen(S, zfBasis({ marketing: luecke }), T0);
  await S.cron(T0 + 60e3);
  let L = await wache(S, /^wache:marketing_luecke$/);
  expect(L.length).toBe(1);
  expect(L[0].titel).toBe("Marketing-Lücke: keine geplanten Entwürfe in den nächsten 14 Tagen (Ziel: meetup_teilnahme)");
  expect(L[0].detail).toMatch(/Optionen/);
  expect(L[0].detail).toMatch(/^A\) Entwürfe in der App vorbereiten/m);
  expect(L[0].detail).toMatch(/^C\) Bewusst pausieren/m);
  // gleicher Zustand: auch nach Erledigung durch den Gründer kein neuer Hinweis
  await S.deps.store.setStatus(L[0].id, "offen", "erledigt", { grund: "zur Kenntnis" }, T0 + 2 * 60e3);
  await zfSetzen(S, zfBasis({ marketing: luecke }), T0 + D);
  await S.cron(T0 + D + 60e3);
  expect((await wache(S, /^wache:marketing_luecke$/, ["offen", "erledigt"])).length).toBe(1);
  // Entwürfe geplant → Lücke geschlossen; später wieder 0 → neuer Hinweis
  await zfSetzen(S, zfBasis({ marketing: { ...luecke, entwuerfeGeplant14: 2 } }), T0 + 2 * D);
  await S.cron(T0 + 2 * D + 60e3);
  expect(await wache(S, /^wache:marketing_luecke$/)).toEqual([]);
  await zfSetzen(S, zfBasis({ marketing: luecke }), T0 + 3 * D);
  await S.cron(T0 + 3 * D + 60e3);
  L = await wache(S, /^wache:marketing_luecke$/);
  expect(L.length).toBe(1);
  // offener Hinweis schließt sich, wenn wieder Entwürfe geplant sind
  await zfSetzen(S, zfBasis({ marketing: { ...luecke, entwuerfeGeplant14: 1 } }), T0 + 3 * D + H);
  await S.cron(T0 + 3 * D + H + 60e3);
  expect(await wache(S, /^wache:marketing_luecke$/)).toEqual([]);
  expect((await wache(S, /^wache:marketing_luecke$/, ["erledigt"])).length).toBe(2);
  // anderes Marketingziel (Bekanntheit) → keine Lücke im Sinne des Plans
  const S2 = await setup();
  await zfSetzen(S2, zfBasis({ marketing: { ziel: "bekanntheit", entwuerfeGeplant14: 0, veroeffentlicht30: 2 } }), T0);
  await S2.cron(T0 + 60e3);
  expect(await wache(S2, /^wache:marketing/)).toEqual([]);
  // App veröffentlicht und weder geplant noch veröffentlicht → bestehender Befund „Marketing-Stillstand“ deckt es ab, kein zweiter Hinweis
  const S3 = await setup();
  await zfSetzen(S3, zfBasis({ phase: "meetups", marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 0, veroeffentlicht30: 0 } }), T0);
  await S3.cron(T0 + 60e3);
  expect(await wache(S3, /^wache:marketing/)).toEqual([]);
  expect((await oberste(S3, "zf_befund")).map((a) => a.ausloeser.befund)).toContain("marketing_stillstand");
});

test("1.16.0 Kennzahlen veraltet: ein Hinweis, schließt sich mit aktuellen Kennzahlen", async () => {
  const S = await setup();
  await zfSetzen(S, zfBasis({ aktualitaet: { kennzahlen: "2026-11-28", aufgaben: "2026-12-03" } }), T0);
  await S.cron(T0 + 60e3);
  await S.cron(T0 + 20 * 60e3);
  const K = await wache(S, /^wache:kennzahlen_veraltet$/);
  expect(K.length).toBe(1);
  expect(K[0].titel).toBe("Kennzahlen veraltet: Stand 2026-11-28 (vor 5 Tagen)");
  await zfSetzen(S, zfBasis({ aktualitaet: { kennzahlen: "2026-12-03", aufgaben: "2026-12-03" } }), T0 + H);
  await S.cron(T0 + H + 60e3);
  expect(await wache(S, /^wache:kennzahlen_veraltet$/)).toEqual([]);
  expect((await wache(S, /^wache:kennzahlen_veraltet$/, ["erledigt"])).length).toBe(1);
  // genau 3 Tage alt ist noch nicht veraltet
  const S2 = await setup();
  await zfSetzen(S2, zfBasis({ aktualitaet: { kennzahlen: "2026-11-30", aufgaben: "2026-12-03" } }), T0);
  await S2.cron(T0 + 60e3);
  expect(await wache(S2, /^wache:kennzahlen/)).toEqual([]);
});

test("1.16.0 Sicherheit: keine Titel oder Texte aus der App, kein Ortsname, nur Hinweise ohne Außenwirkung, nur Testadressen", async () => {
  // Titel passen in kein Feld: eine Zusammenfassung mit Aufgabentitel wird vollständig abgelehnt
  expect(ZF.pruefeZusammenfassung({ ...zfBasis({ fristen: [{ kategorie: "recht", datum: "2026-12-04", prioritaet: "hoch", titel: "Vertrag mit Muster GmbH" }] }), erstellt: T0 }, T0).ok).toBe(false);
  expect(ZF.pruefeZusammenfassung({ ...zfBasis({ marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 0, veroeffentlicht30: 0, text: "Beitrag über Spieleabend" } }), erstellt: T0 }, T0).ok).toBe(false);
  const S = await setup({ text: KI_JSON });
  const z = zfBasis({
    fristen: [{ kategorie: "finanzen", datum: "2026-12-04", prioritaet: "hoch" }],
    zaehler: { aufgabenOffen: 4, aufgabenUeberfaellig: 3, entwuerfeOffen: 0, entscheidungenOffen: 0 },
    kennzahlen: { registrierungenEcht: 7, aktiveNutzer: 3, meetupAnmeldungen: 2, stand: "2026-11-25", trend: "fallend" },
    marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 0, veroeffentlicht30: 1 },
    massnahmen: { wirksam: 0, unwirksam: 2, offen: 1, ohneBewertung: 1 },
    meetup: { datum: "2026-12-10", ortBekannt: false },
    aktualitaet: { kennzahlen: "2026-11-25", aufgaben: "2026-12-03" },
  });
  await zfSetzen(S, z, T0);
  for (let i = 0; i < 4; i++) await S.cron(T0 + 60e3 + i * 20 * 60e3);
  const W = await wache(S, /^wache:/, ["offen", "erledigt", "freigegeben"]);
  expect(W.map((i) => i.idem).sort()).toEqual(["wache:frist:finanzen:2026-12-04", "wache:kennzahlen_veraltet", "wache:marketing_luecke"]);
  for (const i of W) {
    expect(i.action.type).toBe("hinweis");
    expect(istVerboten(i.action.type)).toBe(false);
    expect(i.extern).toBe(false);
    expect(i.titel + i.detail).not.toMatch(/Musterstadt|€\s*\d|[1-9]\d*\s*€|@|https?:/); // „0 € Kosten“ der Optionen ist kein Betrag aus der App
  }
  // keine Aktion mit Außenwirkung irgendwo im Eingang
  for (const i of await S.items(["offen", "freigegeben", "erledigt"])) if (i.action) expect(istVerboten(i.action.type)).toBe(false);
  const ue = (await S.call("auftraege", {}, { now: T0 + 2 * H })).j;
  const vb = ue.vorbericht;
  // ab 2.55: Arbeitsgerüste werden beim Abruf aus der aktuellen Zusammenfassung berechnet – dieselben festen Vorlagen
  expect(ue.gerueste.meetupVorlauf.datum).toBe("2026-12-10");
  expect(ue.gerueste.marketingRaster.termine.length).toBeGreaterThan(0);
  expect(JSON.stringify(ue.gerueste) + JSON.stringify(ue.potenzialStand)).not.toMatch(/Musterstadt|region|€|@|https?:/);
  expect(JSON.stringify(vb)).not.toMatch(/Musterstadt|region/);
  // nur erlaubte Felder im Vorbericht
  // ab 2.54 zusätzlich „technik“ (nur eigene Zähler des Agenten) und „grenzen“ (feste Texte) – beide ohne Daten der App
  // ab 2.55 (Agent 1.18.0) zusätzlich „gerueste“ (feste Vorlagen mit Daten, Kategorien und Zahlen) und technik.stand
  // (nur Kennungen und Kalenderwochen) – ohne Titel, Texte oder Ortsnamen der App
  expect(Object.keys(vb).sort()).toEqual(["aktualitaet", "aussagen", "eingabe", "erstellt", "fristen", "gerueste", "grenzen", "hinweis", "marketing", "massnahmen", "meetup", "phase", "tag", "technik", "tempo", "trend", "v", "vorwocheGleich", "woche", "zfErstellt", "zustand"]);
  expect(Object.keys(vb.technik).sort()).toEqual(["messungTag", "stand", "verbesserungen"]);
  for (const v of vb.technik.verbesserungen) expect(Object.keys(v).sort()).toEqual(["aufwand", "beleg", "id", "nutzen", "t"]);
  for (const [id, x] of Object.entries(vb.technik.stand)) {
    expect(id).toMatch(/^[a-z_]+$/);
    for (const k of Object.keys(x)) expect(["stufe", "seit", "wochen", "woche", "wieder", "nichtMehrWochen"]).toContain(k);
  }
  expect(Object.keys(vb.gerueste).sort()).toEqual(["hinweis", "marketingRaster", "meetupVorlauf", "pruefTermine", "tag"]);
  for (const x of vb.gerueste.pruefTermine) expect(Object.keys(x).sort()).toEqual(["am", "art", "was"]);
  expect(JSON.stringify(vb.gerueste)).not.toMatch(/Musterstadt|region|€|@|https?:/);
  // kein Schutz-Eintrag „Untersagte Aktion“ – der Agent versucht nichts Verbotenes
  const log = (await S.call("protokoll", { seit: 0, max: 500 }, { now: T0 + 2 * H })).j.eintraege;
  expect(log.filter((e) => e.art === "schutz" && /Untersagt/.test(e.was || ""))).toEqual([]);
  // Netz: nur Testadressen (keine neuen externen Empfänger)
  for (const c of S.net.calls) expect(new URL(c.url).hostname).toMatch(/\.test$/);
});
