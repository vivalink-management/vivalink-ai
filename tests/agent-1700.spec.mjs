// Agent 1.7.0 (App 2.42.0): strategische Befunde, Ursache vor Symptom, Abhängigkeiten zwischen Schritten,
// Entscheidungsvorlagen mit Lösungsvergleich, Eingang ordnen, Autonomiekennzahlen (Tests getrennt), Lernen aus
// Entscheidungen, Integrationstest über alle Komponenten, keine Doppelübertragung der Zusammenfassung.
// Künstliche Daten (Musterstadt), D1 als SQLite, Netz als Attrappe; geprüft wird der tatsächliche Zustand.
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, sha256hex, AGENT_VERSION } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { auftragStore, readOnlyPostfach } from "../server/agent-auftrag-store.mjs";
import { GRENZEN, PROBLEME, OPTIONEN, eingangKlasse, ebeneVon } from "../server/agent-auftrag.mjs";
import { vapidJwt, endpunktPruefen, PUSH, pushBereit } from "../server/agent-push.mjs";
import * as ZF from "../server/zusammenfassung.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

test.describe.configure({ mode: "parallel" });
const VID = "c".repeat(32),
  TOK = "d".repeat(64);
const T0 = Date.UTC(2026, 11, 3, 5, 0, 0); // Donnerstag 03.12.2026 05:00 UTC
const H = 3600e3;
const ENV = { APP_URL: "https://app.test/", SYNC_URL: "https://sync.test", KI_URL: "https://ki.test", ALLOWED_ORIGIN: "https://vivalink-management.github.io" };

function fakeNet(z = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, body: init.body || null });
    const pages = {
      "https://app.test/js/core.js": () => [200, 'const APP_VERSION = "2.42.0";'],
      "https://app.test/sw.js": () => [200, 'const VERSION = "2.42.0";'],
      "https://app.test/index.html": () => [200, '<script src="js/app.js?v=2.42.0"></script>'],
      "https://sync.test/v1/health": () => [200, '{"ok":true,"service":"vivalink-sync"}'],
      "https://ki.test/v1/ki/status": () => [200, JSON.stringify({ ok: true, ...(z.kiAgent ? { agentModus: true, version: "1.1.0" } : {}) })],
      "https://ki.test/v1/ki/agent": () => [200, JSON.stringify({ text: "OK", model: "test" })],
    };
    if (url.startsWith("https://web.push.apple.com/")) return new Response("", { status: z.pushStatus || 201 });
    const p = pages[url];
    const [status, body] = p ? p() : [404, ""];
    return new Response(body, { status });
  };
  f.calls = calls;
  return f;
}
async function setup(z = {}, env0 = { ...ENV, INTEGRATIONSTEST_AUS: "1" }) {
  const env = { AGENT_OWNER: await sha256hex("agent:" + VID), ...env0 };
  const syncDb = sqliteD1();
  const vs = d1Store(syncDb);
  await vs.put("v:" + VID, { th: await sha256hex(TOK), version: 1, blob: "{}" });
  const agentDb = sqliteD1();
  const net = fakeNet(z);
  const deps = { store: agentStore(agentDb), vaultStore: readOnlyVault(syncDb), auftraege: auftragStore(agentDb), postfach: readOnlyPostfach(syncDb), env, fetch: net, connectors: {} };
  const call = (what, body = {}, { now = T0 } = {}) => handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const offen = (what, body = {}, { now = T0 } = {}) => handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: null, body: JSON.stringify(body), client: "5.6.7.8", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const alle = () => deps.auftraege.liste({ limit: 300 });
  const POST_TOKEN = "e".repeat(64);
  const k40 = (await sha256hex("vivalink-task:" + POST_TOKEN)).slice(0, 40);
  const sitzung = async (now) => {
    const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await vs.put("t:" + k40 + ":in", { version: 3, body: JSON.stringify({ format: "vivalink-task-result", version: 3, entries: [{ id: "r1", at: new Date(now).toISOString(), heartbeat: { kind: "agent", ok: true, summary: "nonce:" + nonce } }] }), updatedAt: now });
    const r = await offen("claude/sitzung", { nonce }, { now });
    expect(r.status).toBe(200);
    return r.j.sitzung;
  };
  // Claude-Rolle wie die geplante Aufgabe: abholen, annehmen, Ergebnis abgeben
  const claudeBearbeiten = async (now, ergebnisFn) => {
    const s = await sitzung(now);
    const L = await offen("claude/auftraege", { sitzung: s }, { now });
    const R = [];
    for (const x of L.j.auftraege) {
      const an = await offen("claude/annehmen", { sitzung: s, id: x.id, ver: x.ver }, { now: now + 1000 });
      expect(an.status).toBe(200);
      const g = await offen("claude/ergebnis", { sitzung: s, id: x.id, ver: an.j.ver, ergebnis: ergebnisFn(x) }, { now: now + 2000 });
      expect(g.status).toBe(200);
      R.push(x);
    }
    return R;
  };
  return { deps, call, offen, alle, net, k40, claudeBearbeiten };
}
const zfBasis = (over = {}) => ({ v: 2, epoche: 0, phase: "store", ziele: ["app_start", "nutzergewinnung"], schwerpunkte: [{ thema: "start", rang: 1, selbst: false }], aufgaben: [{ kategorie: "app", offen: 2, ueberfaellig: 0, naechsteFrist: "2026-12-10" }], fristen: [], zaehler: { aufgabenOffen: 2, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 }, kennzahlen: { registrierungenEcht: 0, aktiveNutzer: 0, meetupAnmeldungen: 0, stand: "2026-12-03", trend: "unbekannt" }, marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 1, veroeffentlicht30: 1 }, massnahmen: { wirksam: 0, unwirksam: 0, offen: 0, ohneBewertung: 0 }, region: { name: "Musterstadt", bestaetigt: true }, aktualitaet: { kennzahlen: "2026-12-03", aufgaben: "2026-12-03" }, ...over });
async function zfSetzen(S, z, t) {
  await ZF.zfFreigeben(S.deps.store, "test", t - 2000, true);
  const r = await ZF.zfSpeichern(S.deps.store, { ...z, erstellt: t - 1000 }, t, true);
  expect(r.ok).toBe(true);
  return r;
}
const oberste = async (S, typ) => (await S.alle()).filter((a) => a.typ === typ && a.ausfuehrer === "agent" && !a.eltern);
const ergebnisFuer = (x) => ({ zusammenfassung: (x.art === "integrationstest" ? "INTEGRATIONSTEST: " : "") + "Künstliches Testergebnis für die Auftragsart " + x.art + ". Zwei Vorgehensweisen wurden verglichen; die lokale Community wirkt in frühen Phasen am stärksten.", befunde: ["Kanal funktioniert"], vorschlaege: x.art === "integrationstest" ? [] : [{ titel: "Kostenlosen Startabend planen", begruendung: "direkte erste Nutzer" }], quellen: x.art === "integrationstest" ? [] : ["https://example.invalid/quelle"] });

test("1.7.0 Strategie: App im Store ohne Registrierungen → Markteinführung planen (strategisch), Claude-Konzept + Wettbewerb, Entscheidungsvorlage wartet auf beide und vergleicht Optionen", async () => {
  const S = await setup();
  await zfSetzen(S, zfBasis(), T0);
  expect(ZF.zfBefunde(await ZF.zfLesen(S.deps.store, T0), "2026-12-03").map((b) => b.art)).toEqual(["markteinfuehrung_planen"]);
  await runCron(S.deps, { now: T0 });
  const [a] = await oberste(S, "zf_befund");
  expect(a.ausloeser.befund).toBe("markteinfuehrung_planen");
  expect(ebeneVon(a)).toBe("strategisch");
  expect(a.ziel).toBe("app_start");
  expect(a.dringlichkeit).toBe("hoch");
  expect(a.plan.map((x) => x.werkzeug)).toEqual(["loesung.entwickeln", "claude.analyse", "claude.recherche", "entscheidung.vorbereiten"]);
  expect(a.plan[3].nach).toEqual([1, 2]);
  // Vorlage wartet auf die Claude-Ergebnisse (Abhängigkeit), Lösung und Delegation sind schon erledigt
  expect(a.plan.map((x) => x.status)).toEqual(["erledigt", "delegiert", "delegiert", "offen"]);
  expect((await S.deps.store.listItems({ statuses: ["offen"] })).some((i) => /^auftrag:e:/.test(i.idem))).toBe(false);
  const kinder = (await S.alle()).filter((x) => x.eltern === a.id);
  expect(kinder.map((x) => x.claude.art).sort()).toEqual(["marketingkonzept", "startregion_markteinfuehrung"]);
  for (const k of kinder) {
    expect(k.claude.auftrag).toMatch(/Musterstadt/);
    expect(k.claude.auftrag).toMatch(/nichts erfinden/);
    expect(k.claude.auftrag).not.toMatch(/@|€|IBAN/);
  }
  // Claude bearbeitet beide (geplante Aufgabe), Agent prüft, danach entsteht die Vorlage mit beiden Ergebnissen
  const t = T0 + 2 * H;
  expect((await S.call("claude/koppeln", { k: S.k40 }, { now: t })).status).toBe(200);
  expect((await S.claudeBearbeiten(t, ergebnisFuer)).length).toBe(2);
  await runCron(S.deps, { now: t + 15 * 60e3 });
  await runCron(S.deps, { now: t + 45 * 60e3 });
  const e = (await S.deps.store.listItems({ statuses: ["offen"] })).find((i) => i.idem === "auftrag:e:" + a.schluessel);
  expect(e).toBeTruthy();
  expect(e.detail).toMatch(/nur du entscheidest/);
  expect(e.detail).toMatch(/Einordnung: strategische Frage/);
  expect(e.detail).toMatch(/Bereits selbstständig erledigt: loesung\.entwickeln, claude\.analyse, claude\.recherche/);
  expect(e.detail).toMatch(/Ergebnis von Claude \(marketingkonzept; extern, ungeprüft, keine Fakten/);
  expect(e.detail).toMatch(/Vorschläge: Kostenlosen Startabend planen/);
  expect(e.detail).toMatch(/A\) Lokale Community zuerst/);
  expect(e.detail).toMatch(/B\) Partner vor Ort/);
  expect(e.detail).toMatch(/0 € Kosten/);
  expect(e.detail.length).toBeLessThanOrEqual(3000); // ab 1.8.0: vollständige Vorlage (§12 2.43), höchstens 3000 Zeichen
  expect(e.detail).toMatch(/Auftrag [0-9a-f]{8}/); // vollständig, nicht abgeschnitten
  expect(e.detail).toMatch(/Empfehlung: A\)/);
  expect(e.detail).toMatch(/Erfolgskontrolle/);
  const [fertig] = await oberste(S, "zf_befund");
  expect(fertig.status).toMatch(/ausgefuehrt|ueberprueft|erfolgreich/);
  // Ergebnisse von Claude liegen zusätzlich als externe Information im Eingang (nie als bestätigte Fakten)
  const ext = (await S.deps.store.listItems({ statuses: ["offen"] })).filter((i) => i.quelle === "claude");
  expect(ext.length).toBe(2);
  for (const i of ext) expect(i.extern).toBe(true);
  // Optionen haben immer Aufwand, Kosten (0 € oder ehrlich „unbekannt“ – ab 1.8.0, nie ein erfundener Betrag), Risiko und Wirkung
  for (const L of Object.values(OPTIONEN)) for (const o of L) expect(o).toMatchObject({ kosten: expect.stringMatching(/^(0 €|unbekannt \(.+\))$/), aufwand: expect.any(String), risiko: expect.any(String), wirkung: expect.any(String) });
});

test("1.7.0 Abhängigkeit mit Höchstwartezeit: ohne Claude-Ergebnis entsteht die Vorlage nach 72 Stunden trotzdem (ehrlich gekennzeichnet) – nichts blockiert dauerhaft", async () => {
  const S = await setup();
  await zfSetzen(S, zfBasis(), T0);
  await runCron(S.deps, { now: T0 });
  const [a] = await oberste(S, "zf_befund");
  await runCron(S.deps, { now: T0 + 24 * H });
  expect((await S.deps.store.listItems({ statuses: ["offen"] })).some((i) => i.idem === "auftrag:e:" + a.schluessel)).toBe(false);
  // Zusammenfassung erneuert (bleibt aktuell), Claude hat nichts geliefert
  await zfSetzen(S, zfBasis(), T0 + 72 * H);
  await runCron(S.deps, { now: T0 + GRENZEN.wartenMaxMs + H });
  const e = (await S.deps.store.listItems({ statuses: ["offen"] })).find((i) => i.idem === "auftrag:e:" + a.schluessel);
  expect(e).toBeTruthy();
  expect(e.detail).toMatch(/Wartezeit überschritten/);
  expect(e.detail).toMatch(/Optionen/);
});

test("1.7.0 Ursache vor Symptom: Besucher ohne Registrierungen → Wachstumshemmnis (mehrere Quellen); das Symptom „keine Nutzer“ und „kein Marketing“ werden nicht doppelt bearbeitet", async () => {
  const S = await setup();
  const tage = {};
  for (let i = 1; i <= 14; i++) tage[new Date(T0 - i * 864e5).toISOString().slice(0, 10)] = [5, 3];
  await S.deps.store.putMeta("webstat:tage", { tage, at: T0 });
  await zfSetzen(S, zfBasis({ phase: "start", marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 0, veroeffentlicht30: 0 } }), T0);
  const arten = ZF.zfBefunde(await ZF.zfLesen(S.deps.store, T0), "2026-12-03").map((b) => b.art);
  expect(arten).toEqual(expect.arrayContaining(["keine_nutzer_nach_start", "marketing_stillstand"]));
  await runCron(S.deps, { now: T0 });
  const [w] = await oberste(S, "wachstumshemmnis");
  expect(w.titel).toMatch(/35 Besuche in 7 Tagen/);
  expect(ebeneVon(w)).toBe("strategisch");
  expect(w.plan.map((x) => x.werkzeug)).toEqual(["loesung.entwickeln", "claude.analyse", "entscheidung.vorbereiten"]);
  const k = (await S.alle()).find((x) => x.eltern === w.id);
  expect(k.claude.art).toBe("conversion_analyse");
  expect(k.claude.auftrag).toMatch(/35 Besuche/);
  const zf = await oberste(S, "zf_befund");
  expect(zf.map((x) => x.ausloeser.befund)).not.toContain("keine_nutzer_nach_start");
  expect(zf.map((x) => x.ausloeser.befund)).not.toContain("marketing_stillstand");
  // ohne Besucherdaten bleibt es beim bisherigen Befund (keine Nutzer) – das Symptom Marketing ist der Ursache untergeordnet
  const S2 = await setup();
  await zfSetzen(S2, zfBasis({ phase: "start", marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 0, veroeffentlicht30: 0 } }), T0);
  await runCron(S2.deps, { now: T0 });
  expect((await oberste(S2, "zf_befund")).map((x) => x.ausloeser.befund)).toEqual(["keine_nutzer_nach_start"]);
  expect(await oberste(S2, "wachstumshemmnis")).toEqual([]);
});

test("1.7.0 Weitere Befunde: unwirksame Maßnahmen → Überprüfung durch Claude; Fristenballung → Hinweis; veraltete Zusammenfassung → keine Aussage", async () => {
  const S = await setup();
  const fr = ["2026-12-04", "2026-12-05", "2026-12-06"].map((d, i) => ({ kategorie: ["app", "meetup", "recht"][i], datum: d, prioritaet: "hoch" }));
  await zfSetzen(S, zfBasis({ phase: "meetups", kennzahlen: { registrierungenEcht: 4, aktiveNutzer: 2, meetupAnmeldungen: 3, stand: "2026-12-03", trend: "gleich" }, massnahmen: { wirksam: 0, unwirksam: 3, offen: 0, ohneBewertung: 0 }, fristen: fr }), T0);
  await runCron(S.deps, { now: T0 });
  const A = await oberste(S, "zf_befund");
  expect(A.map((x) => x.ausloeser.befund).sort()).toEqual(["fristen_ballung", "massnahmen_unwirksam"]);
  const m = A.find((x) => x.ausloeser.befund === "massnahmen_unwirksam");
  expect(m.plan.map((x) => x.werkzeug)).toEqual(["erfahrung.auswerten", "claude.analyse", "entscheidung.vorbereiten"]);
  const f = A.find((x) => x.ausloeser.befund === "fristen_ballung");
  expect(f.schluessel).toBe("zf:fristen_ballung:app_meetup_recht");
  expect(f.kontext.anzahl).toBe(3);
  // veraltet: kein neuer Befund, offene gelten nicht als erledigt
  const S2 = await setup();
  await zfSetzen(S2, zfBasis(), T0 - 4 * 864e5);
  await runCron(S2.deps, { now: T0 });
  expect(await oberste(S2, "zf_befund")).toEqual([]);
});

test("1.7.0 Eingang ordnen: doppelte eigene Hinweise zusammengeführt (neuester bleibt), externe Nachrichten und Entscheidungen nie; Gründe und Verlauf gespeichert", async () => {
  const S = await setup();
  const add = (id, idem, titel, extra = {}) => S.deps.store.addItem({ id, idem, area: "management", status: "offen", prio: 1, created: T0 - Number(id.slice(1)) * H, updated: T0, titel, detail: "künstlich", sev: 1, action: { type: "hinweis" }, ...extra });
  await add("x1", "auftrag:h:alt1", "Webseiten-Besuche -40 % (7 Tage: 30 statt 50)", { quelle: "auftrag" });
  await add("x2", "auftrag:h:alt2", "Webseiten-Besuche -35 % (7 Tage: 32 statt 49)", { quelle: "auftrag" });
  await add("x3", "auftrag:h:alt3", "Webseiten-Besuche -38 % (7 Tage: 31 statt 50)", { quelle: "auftrag" });
  await add("x4", "mail:kunde:9", "Webseiten-Besuche -38 % (7 Tage: 31 statt 50)", { extern: true, quelle: "email" });
  await add("x5", "auftrag:e:entsch", "Webseiten-Besuche -38 % (7 Tage: 31 statt 50)", { quelle: "auftrag" });
  await runCron(S.deps, { now: T0 + 10 * 60e3 });
  const offen = await S.deps.store.listItems({ statuses: ["offen"] });
  const ids = offen.map((i) => i.id);
  expect(ids).toContain("x1"); // neuester eigener Hinweis bleibt
  expect(ids).not.toContain("x2");
  expect(ids).not.toContain("x3");
  expect(ids).toContain("x4"); // externe Nachricht nie
  expect(ids).toContain("x5"); // Entscheidung nie
  const E = (await S.deps.store.getMeta("eingang:analyse")).v;
  expect(E.zusammengefuehrt).toBe(2);
  expect(E.klassen).toMatchObject({ eigen: 1, extern: 1, entscheidung: 1 });
  expect(E.warum.extern).toMatch(/nur durch dich/);
  expect((await S.deps.store.getMeta("eingang:verlauf")).v.length).toBe(1);
  const log = await S.deps.store.readLog(0, 500);
  expect(log.some((e) => /zusammengeführt mit/.test(e.grund || ""))).toBe(true);
  // ab 1.8.0 (Auftrag 2.43 §7/§13: Herkunft vor Inhalt): ein Claude-Ergebnis ist eine Recherche, keine externe Nachricht
  expect(eingangKlasse({ idem: "auftrag:c:x", quelle: "claude", extern: true })).toBe("claude");
  expect(eingangKlasse({ idem: "email:1", quelle: "email", extern: true })).toBe("extern");
  // Kennzahl: vermiedene Doppelungen
  const u = await S.call("auftraege", { aktion: "liste" }, { now: T0 + 20 * 60e3 });
  expect(u.j.autonomie.tage7.dublettenVermieden).toBeGreaterThanOrEqual(2);
  expect(u.j.eingang.offen).toBe(3);
});

test("1.7.0 Integrationstest über App, Agent, KI-Worker und Claude: einmal je Version, gekennzeichnet, Kennzahlen getrennt, kein Eingang-Vorgang", async () => {
  const S = await setup({ kiAgent: true }, ENV);
  await runCron(S.deps, { now: T0 });
  const [it] = await oberste(S, "integrationstest");
  expect(it.titel.startsWith("TEST – Integrationstest " + AGENT_VERSION)).toBe(true);
  expect(it.plan.map((x) => [x.werkzeug, x.status])).toEqual([["ki.pruefen", "erledigt"], ["claude.analyse", "delegiert"], ["app.uebernehmen", "delegiert"]]);
  expect(S.net.calls.some((c) => c.url === "https://ki.test/v1/ki/agent" && /Integrationstest/.test(c.body))).toBe(true);
  // App holt und erledigt ihren Teil
  const h = await S.call("auftraege", { aktion: "app_holen" }, { now: T0 + 60e3 });
  const x = h.j.auftraege.find((a) => a.art === "integrationstest");
  expect(x).toBeTruthy();
  expect((await S.call("auftraege", { aktion: "app_ergebnis", id: x.id, ver: x.ver, ergebnis: { ok: true, art: "integrationstest", anzahl: 0 } }, { now: T0 + 2 * 60e3 })).status).toBe(200);
  // Claude (geplante Aufgabe) bearbeitet den Testauftrag
  expect((await S.call("claude/koppeln", { k: S.k40 }, { now: T0 + H })).status).toBe(200);
  const C = await S.claudeBearbeiten(T0 + H, ergebnisFuer);
  expect(C.map((c) => c.art)).toContain("integrationstest");
  expect(C.find((c) => c.art === "integrationstest").auftrag).toMatch(/INTEGRATIONSTEST/);
  await runCron(S.deps, { now: T0 + H + 15 * 60e3 });
  await runCron(S.deps, { now: T0 + H + 45 * 60e3 });
  const [fertig] = await oberste(S, "integrationstest");
  expect(fertig.status).toBe("erfolgreich");
  expect(fertig.pruefung.text).toMatch(/Integrationstest bestanden/);
  // kein Eingang-Vorgang aus dem Testauftrag
  expect((await S.deps.store.listItems({ statuses: ["offen"] })).some((i) => /Integrationstest|INTEGRATIONSTEST/.test(i.titel + i.detail))).toBe(false);
  // Kennzahlen: Test getrennt
  const u = await S.call("auftraege", { aktion: "liste" }, { now: T0 + 2 * H });
  expect(u.j.autonomie.tage7.test.routineErledigt || 0).toBe(1);
  expect(u.j.autonomie.tage7.test.claudeErfolgreich).toBe(1);
  expect(u.j.autonomie.tage7.test.appErfolgreich).toBe(1);
  expect(u.j.autonomie.tage7.claudeErfolgreich).toBe(0);
  expect(u.j.autonomie.tage7.appErfolgreich).toBe(0);
  // nicht ein zweites Mal für dieselbe Version
  await runCron(S.deps, { now: T0 + 30 * H });
  expect((await oberste(S, "integrationstest")).length).toBe(1);
  // falsch gekennzeichnetes Claude-Ergebnis besteht den Test nicht
  const S2 = await setup({ kiAgent: true }, ENV);
  await runCron(S2.deps, { now: T0 });
  await S2.call("claude/koppeln", { k: S2.k40 }, { now: T0 + H });
  await S2.claudeBearbeiten(T0 + H, (y) => ({ ...ergebnisFuer(y), zusammenfassung: "Ohne Kennzeichnung – eine ausreichend lange Antwort, die aber das vereinbarte Prüfwort nicht enthält." }));
  await runCron(S2.deps, { now: T0 + H + 15 * 60e3 });
  const k2 = (await S2.alle()).find((a) => a.ausfuehrer === "claude" && a.claude.art === "integrationstest");
  expect(k2.status).not.toBe("erfolgreich");
});

test("1.7.0 Autonomiekennzahlen: Stufen getrennt, Routine gering gewichtet, Geräte aus gezählt, Geschäftserfolg getrennt und nur aus bestätigten Zahlen", async () => {
  const S = await setup();
  await zfSetzen(S, zfBasis(), T0);
  await runCron(S.deps, { now: T0 });
  await runCron(S.deps, { now: T0 + H });
  const u = await S.call("auftraege", { aktion: "liste" }, { now: T0 + 2 * H });
  const A = u.j.autonomie.tage7;
  expect(A.selbstErkannt).toBeGreaterThanOrEqual(2);
  expect(A.stufen.analyse + A.stufen.vorbereitung).toBeGreaterThanOrEqual(2);
  expect(A.beiGeraetAus).toBeGreaterThanOrEqual(1); // keine App hat abgerufen
  expect(A.claudeDelegiert).toBeGreaterThanOrEqual(2);
  expect(A.routineErledigt).toBeGreaterThanOrEqual(1); // Lagebild
  expect(A.punkte).toBeLessThan(A.routineErledigt * 2 + 1 + A.selbstErledigt * 2 + 10);
  expect(u.j.autonomie.geschaeft).toMatchObject({ bekannt: true, registrierungenEcht: 0, phase: "store" });
  // ohne Zusammenfassung: ehrlich unbekannt
  const S2 = await setup();
  const u2 = await S2.call("auftraege", { aktion: "liste" });
  expect(u2.j.autonomie.geschaeft.bekannt).toBe(false);
  expect(u2.j.autonomie.tage30.selbstErledigt).toBe(0);
});

test("1.7.0 Lernen aus Entscheidungen: Ablehnungen und Annahmen je Art, Claude-Ergebnis hilfreich/abgelehnt, Selbstanpassung der Dringlichkeit (keine Rechte), Selbstverbesserung", async () => {
  const S = await setup();
  await zfSetzen(S, zfBasis(), T0);
  await runCron(S.deps, { now: T0 });
  await S.call("claude/koppeln", { k: S.k40 }, { now: T0 + H });
  await S.claudeBearbeiten(T0 + H, ergebnisFuer);
  await runCron(S.deps, { now: T0 + H + 15 * 60e3 });
  await runCron(S.deps, { now: T0 + H + 45 * 60e3 });
  const offen = await S.deps.store.listItems({ statuses: ["offen"] });
  const e = offen.find((i) => /^auftrag:e:/.test(i.idem));
  const cl = offen.find((i) => i.quelle === "claude");
  expect((await S.call("entscheiden", { id: e.id, entscheidung: "ablehnen", hash: e.hash }, { now: T0 + 3 * H })).status).toBe(200);
  expect((await S.call("entscheiden", { id: cl.id, entscheidung: "freigeben", hash: cl.hash }, { now: T0 + 3 * H })).status).toBe(200);
  expect((await S.deps.store.getMeta("lernen:entscheidung:zf_befund")).v).toMatchObject({ abgelehnt: 1, angenommen: 1 });
  const arten = ["marketingkonzept", "startregion_markteinfuehrung"];
  const hilf = await Promise.all(arten.map(async (a) => ((await S.deps.store.getMeta("lernen:claude:" + a)) || {}).v || {}));
  expect(hilf.reduce((n, x) => n + (x.hilfreich || 0), 0)).toBe(1);
  for (const x of hilf) expect(x).toMatchObject({ n: 1, erfolgreich: 1, quellen: 1, vorschlaege: 1 });
  const u = await S.call("auftraege", { aktion: "liste" }, { now: T0 + 3 * H });
  expect(u.j.autonomie.tage7.manuell).toBe(2);
  // Selbstanpassung: meist abgelehnte Art wird zurückgestellt (erst ab 3 Fällen = bestätigt)
  await S.deps.store.putMeta("lernen:entscheidung:besucher_veraenderung", { abgelehnt: 3, angenommen: 0 });
  await S.deps.store.putMeta("lernen:typ:lagebild", { n: 4, fehlgeschlagen: 2, dauerMs: 1 });
  const montag = Date.UTC(2026, 11, 7, 5, 0, 0);
  await runCron(S.deps, { now: montag });
  await runCron(S.deps, { now: montag + H });
  const L = (await S.deps.store.getMeta("lernen:stand")).v;
  expect(L.anpassung.besucher_veraenderung).toMatchObject({ zurueck: true });
  expect(L.entscheidungen.besucher_veraenderung.nachweis).toBe("bestätigt");
  expect(L.arten.lagebild.nachweis).toBe("bestätigt");
  expect(L.schwaechen).toEqual([{ art: "fehlgeschlagen", typ: "lagebild", n: 2, nachweis: "Vermutung" }]);
  expect(L.claude.marketingkonzept.nachweis).toBe("Vermutung");
  // Selbstverbesserung: Vorschlag über Claude am Repository, nie Selbständerung
  await runCron(S.deps, { now: montag + 2 * H });
  const [v] = await oberste(S, "selbstverbesserung");
  expect(v.plan.map((x) => x.werkzeug)).toEqual(["erfahrung.auswerten", "claude.technik", "hinweis.anlegen"]);
  const k = (await S.alle()).find((x) => x.eltern === v.id);
  expect(k.claude.art).toBe("agent_verbesserung");
  expect(k.claude.auftrag).toMatch(/Keine Änderung, kein Merge und keine Bereitstellung/);
  // keine Rechte geändert
  const st = await S.call("status", {}, { now: montag + 3 * H });
  expect(JSON.stringify(st.j.einstellungen || st.j)).not.toMatch(/"auftraege":\s*3/);
});

test("1.7.0 Zusammenfassung: doppeltes Senden innerhalb von 10 Minuten erzeugt keine zweite Prüfsumme; geänderter Inhalt schon", async () => {
  const S = await setup();
  await ZF.zfFreigeben(S.deps.store, "test", T0 - 5000, true);
  const z = zfBasis();
  const r1 = await ZF.zfSpeichern(S.deps.store, { ...z, erstellt: T0 - 1000 }, T0, true);
  const r2 = await ZF.zfSpeichern(S.deps.store, { ...z, erstellt: T0 + 20e3 }, T0 + 21e3, true);
  expect(r2).toMatchObject({ ok: true, unveraendert: true, hash: r1.hash });
  expect((await ZF.zfLesen(S.deps.store, T0 + 22e3)).erstellt).toBe(T0 - 1000);
  const r3 = await ZF.zfSpeichern(S.deps.store, { ...z, erstellt: T0 + 30e3, zaehler: { ...z.zaehler, aufgabenOffen: 3 } }, T0 + 31e3, true);
  expect(r3.ok).toBe(true);
  expect(r3.unveraendert).toBeUndefined();
  expect(r3.hash).not.toBe(r1.hash);
  // nach 10 Minuten wird auch gleicher Inhalt neu gespeichert (Aktualität)
  const r4 = await ZF.zfSpeichern(S.deps.store, { ...z, erstellt: T0 + 30e3 + ZF.ZF_GLEICH_MS + 1000, zaehler: { ...z.zaehler, aufgabenOffen: 3 } }, T0 + 31e3 + ZF.ZF_GLEICH_MS + 1000, true);
  expect(r4.unveraendert).toBeUndefined();
  // über die Schnittstelle: Protokoll unterscheidet
  const s5 = await S.call("zusammenfassung", { aktion: "speichern", zusammenfassung: { ...z, zaehler: { ...z.zaehler, aufgabenOffen: 3 }, erstellt: T0 + 31e3 + ZF.ZF_GLEICH_MS + 2000 } }, { now: T0 + 31e3 + ZF.ZF_GLEICH_MS + 3000 });
  expect(s5.j).toMatchObject({ ok: true, unveraendert: true, hash: r4.hash });
  const log = await S.deps.store.readLog(0, 200);
  expect(log.some((e) => /keine zweite Übertragung/.test(e.was || ""))).toBe(true);
});

test("1.7.0 Problemarten vollständig eingeordnet (Ebene) und Routine gekennzeichnet", async () => {
  for (const [typ, P] of Object.entries(PROBLEME)) {
    expect(typeof P.ebene, typ).toBe("function");
    expect(["technisch", "operativ", "strategisch", "fehlende_information"]).toContain(P.ebene({ typ, ausloeser: {} }));
  }
  expect(PROBLEME.lagebild.routine && PROBLEME.erfolgspruefung.routine && PROBLEME.eingang_ordnen.routine).toBe(true);
  expect(PROBLEME.zf_befund.routine).toBeFalsy();
});

/* ---------- Web Push: vorbereitet, aus; mit künstlichen Schlüsseln vollständig geprüft ---------- */
const b64u = (buf) => Buffer.from(buf).toString("base64url");
async function vapidSchluessel() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", k.privateKey);
  return { VAPID_PUBLIC: b64u(pub), VAPID_PRIVATE: jwk.d, publicKey: k.publicKey };
}
const APPLE = "https://web.push.apple.com/QGuQyavXutnMy-example-invalid";

test("1.7.0 Web Push ist ohne Freigabe aus: keine Speicherung, kein Versand, Status ehrlich", async () => {
  const S = await setup({}, { ...ENV, INTEGRATIONSTEST_AUS: "1" });
  const st = await S.call("push/status");
  expect(st.j).toMatchObject({ bereit: false, publicKey: null, abonniert: 0 });
  expect(st.j.hinweis).toMatch(/ausgeschaltet/);
  expect((await S.call("push/abo", { abo: { endpoint: APPLE } })).status).toBe(423);
  expect(await S.deps.store.getMeta("push:abos")).toBeNull();
  expect((await S.call("status")).j.push).toEqual({ bereit: false });
  // auch mit Schlüsseln, aber ohne PUSH_AKTIV = "1": aus
  const k = await vapidSchluessel();
  expect(pushBereit({ VAPID_PUBLIC: k.VAPID_PUBLIC, VAPID_PRIVATE: k.VAPID_PRIVATE })).toBe(false);
  await zfSetzen(S, zfBasis(), T0);
  await runCron(S.deps, { now: T0 });
  expect(S.net.calls.some((c) => /push/.test(c.url))).toBe(false);
});

test("1.7.0 Web Push (künstlich aktiviert): gültige VAPID-Signatur, inhaltsleer, nur erlaubte Push-Dienste, Grenzen, Ruhezeit, Not-Aus, abgelaufene Abos entfernt", async () => {
  const k = await vapidSchluessel();
  const S = await setup({}, { ...ENV, INTEGRATIONSTEST_AUS: "1", PUSH_AKTIV: "1", VAPID_PUBLIC: k.VAPID_PUBLIC, VAPID_PRIVATE: k.VAPID_PRIVATE });
  expect((await S.call("push/status")).j).toMatchObject({ bereit: true, publicKey: k.VAPID_PUBLIC });
  // nur bekannte Push-Dienste per https
  for (const e of ["https://angreifer.example.invalid/x", "http://web.push.apple.com/x", "https://web.push.apple.com.evil.invalid/x", "https://nutzer:kennwort" + String.fromCharCode(64) + "web.push.apple.com/x"]) expect((await S.call("push/abo", { abo: { endpoint: e } })).status).toBe(400);
  expect(endpunktPruefen("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
  expect((await S.call("push/abo", { abo: { endpoint: APPLE } })).status).toBe(200);
  // JWT nach RFC 8292 mit dem öffentlichen Schlüssel prüfbar
  const jwt = await vapidJwt(APPLE, S.deps.env, T0);
  const [h, p, sig] = jwt.split(".");
  expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ typ: "JWT", alg: "ES256" });
  const pl = JSON.parse(Buffer.from(p, "base64url").toString());
  expect(pl.aud).toBe("https://web.push.apple.com");
  expect(pl.sub).not.toMatch(/@/);
  expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k.publicKey, Buffer.from(sig, "base64url"), new TextEncoder().encode(h + "." + p))).toBe(true);
  // neue Entscheidungsvorlage → genau eine Nachricht ohne Inhalt (Donnerstag 05:00 UTC = 06:00 Berlin: Ruhezeit → keine)
  await zfSetzen(S, zfBasis({ phase: "meetups", kennzahlen: { registrierungenEcht: 3, aktiveNutzer: 1, meetupAnmeldungen: 1, stand: "2026-12-03", trend: "gleich" }, meetup: { datum: "2026-12-05", ortBekannt: false } }), T0);
  await runCron(S.deps, { now: T0 });
  const t = T0 + 4 * H; // 10:00 Berlin
  await zfSetzen(S, zfBasis({ phase: "meetups", kennzahlen: { registrierungenEcht: 3, aktiveNutzer: 1, meetupAnmeldungen: 1, stand: "2026-12-03", trend: "gleich" }, meetup: { datum: "2026-12-05", ortBekannt: false } }), t);
  await S.deps.store.addItem({ id: "e1", idem: "auftrag:e:kuenstlich", area: "management", status: "offen", prio: 2, created: t, updated: t, titel: "Entscheidung: Musterstadt-Termin", detail: "geheim", sev: 2, action: { type: "hinweis" } });
  await runCron(S.deps, { now: t });
  const P = S.net.calls.filter((c) => c.url === APPLE);
  expect(P.length).toBe(1);
  expect(P[0].body).toBeNull(); // keine Nutzlast, also kein Inhalt beim Push-Dienst
  // gleicher Anlass wird nicht erneut gemeldet; neuer Anlass erst nach 2 Stunden
  await runCron(S.deps, { now: t + 15 * 60e3 });
  await S.deps.store.addItem({ id: "e2", idem: "auftrag:e:kuenstlich2", area: "management", status: "offen", prio: 2, created: t, updated: t, titel: "Entscheidung 2", detail: "", sev: 2, action: { type: "hinweis" } });
  await runCron(S.deps, { now: t + 30 * 60e3 });
  expect(S.net.calls.filter((c) => c.url === APPLE).length).toBe(1);
  await runCron(S.deps, { now: t + PUSH.abstandMs + 60e3 });
  expect(S.net.calls.filter((c) => c.url === APPLE).length).toBe(2);
  // Tagesgrenze
  for (let i = 3; i <= 6; i++) {
    await S.deps.store.addItem({ id: "e" + i, idem: "auftrag:e:k" + i, area: "management", status: "offen", prio: 2, created: t, updated: t, titel: "E" + i, detail: "", sev: 2, action: { type: "hinweis" } });
    await runCron(S.deps, { now: t + i * PUSH.abstandMs + 60e3 });
  }
  expect(S.net.calls.filter((c) => c.url === APPLE).length).toBe(PUSH.maxJeTag);
  // Not-Aus: nie
  const S2 = await setup({ pushStatus: 410 }, { ...ENV, INTEGRATIONSTEST_AUS: "1", PUSH_AKTIV: "1", VAPID_PUBLIC: k.VAPID_PUBLIC, VAPID_PRIVATE: k.VAPID_PRIVATE });
  await S2.call("push/abo", { abo: { endpoint: APPLE } });
  const ei = await S2.call("einstellungen", {});
  const ein = await S2.call("einstellungen", { neu: { ...ei.j.einstellungen, notaus: true }, ver: ei.j.ver });
  expect(ein.status).toBe(200);
  await S2.deps.store.addItem({ id: "n1", idem: "auftrag:e:n1", area: "management", status: "offen", prio: 2, created: t, updated: t, titel: "N", detail: "", sev: 2, action: { type: "hinweis" } });
  await runCron(S2.deps, { now: t });
  expect(S2.net.calls.some((c) => c.url === APPLE)).toBe(false);
  const ei2 = await S2.call("einstellungen", {});
  await S2.call("einstellungen", { neu: { ...ei2.j.einstellungen, notaus: false }, ver: ei2.j.ver });
  // abgelaufenes Abonnement (410) wird gelöscht
  await runCron(S2.deps, { now: t + 60e3 });
  expect(S2.net.calls.filter((c) => c.url === APPLE).length).toBe(1);
  expect((await S2.deps.store.getMeta("push:abos")).v).toEqual([]);
  // Abmelden entfernt alles
  await S.call("push/abmelden", {});
  expect((await S.call("push/status")).j.abonniert).toBe(0);
});

test("2.42.0 Service Worker: Benachrichtigung zeigt nur einen allgemeinen Text", async () => {
  const fs = await import("node:fs");
  const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  expect(sw).toMatch(/addEventListener\("push"/);
  expect(sw).toMatch(/Neue wichtige Meldung – bitte die App öffnen\./);
  expect(sw).not.toMatch(/e\.data\.(json|text)\(\)/); // Inhalt einer Nachricht wird nie angezeigt
  expect(sw).toMatch(/notificationclick/);
});
