// Phase 3 (ab 2.16): Empfehlung → Maßnahme, Antworten von Claude/ChatGPT einlesen, Monatsrückblick, Langzeit-Trends,
// Störungsmeldung an Claude – und ihr Zusammenspiel (Empfehlung → Maßnahme → Auswertung → Rückblick → Gedächtnis →
// nächste Beratung). Nur künstliche Daten; KI-Gegenstelle mit Attrappe; Aufgaben-Postfach des lokalen Testservers.
import { test, expect } from "@playwright/test";
import { setupVoice, msgCount } from "./voice-fakes.mjs";
import { seed, nav, kv } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";
import { alarm, melden } from "../scripts/ki-aufgabe.mjs";

const ask = async (page, q) => {
  const n = await msgCount(page);
  await page.fill("#chatIn", q);
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => msgCount(page)).toBe(n + 2);
  return page.evaluate(() => S.chatMsgs.at(-1));
};
const REC = "[Empfehlung] Option A: Erinnerung als Instagram-Story am Vortag (0 €, 1 Stunde). Option B: Warteliste in der App (0 €, 3 Stunden). Ich empfehle Option A, weil sie kostenlos ist und sofort wirkt. Erster Schritt diese Woche: Story-Vorlage anlegen. Erfolg messen nach 3 Wochen an den Absagen. Was fehlt: nichts Wesentliches.";

test("Empfehlung → Maßnahme: Vorschlag mit passender Kennzahl und Prüftermin, nur durch Tippen; Ausgangswert gespeichert; Rückgängig; keine Dublette", async ({ page }) => {
  await setupVoice(page, { chat: () => ({ response: REC }) });
  await page.evaluate(async () => (addVal(S.metrics.find((m) => m.key === "noshow").id, { date: today(), value: 5, status: "confirmed", src: "manual" }), await save()));
  await page.click('button[data-a="chatNew"]');
  const n0 = await page.evaluate(() => S.tasks.filter((t) => t.measure).length);
  const m = await ask(page, "Was empfiehlst du gegen kurzfristige Absagen?");
  const x = m.actions.find((a) => a.type === "measure.add");
  expect(x).toMatchObject({ status: "vorschlag", args: { title: "Erinnerung als Instagram-Story am Vortag", metric: "noshow" } });
  expect(x.args.checkAt).toBe(await page.evaluate(() => addDays(today(), 21)));
  expect(x.title).toContain("Kennzahl Absagen und Nichterscheinen");
  expect(await page.evaluate(() => S.tasks.filter((t) => t.measure).length)).toBe(n0); // nichts automatisch
  const bub = page.locator(".msg.ai .bub").nth((await page.locator(".msg.ai .bub").count()) - 1); // feste Nachricht (nicht „die jeweils letzte“)
  await bub.locator('button[data-a="chatAct"]').click();
  await expect(bub.locator(".ca")).toContainText("✅ erledigt");
  const t = await page.evaluate(() => S.tasks.find((t) => t.measure && t.title === "Erinnerung als Instagram-Story am Vortag"));
  expect(t.measure).toMatchObject({ metric: "noshow", baseline: { value: 5 }, outcome: null, finding: "Empfehlung aus dem KI-Chat" });
  // gleiche Empfehlung erneut → kein neuer Vorschlag
  const m2 = await ask(page, "Und was empfiehlst du noch gegen Absagen?");
  expect((m2.actions || []).filter((a) => a.type === "measure.add")).toEqual([]);
  // Rückgängig entfernt die Maßnahme
  await page.waitForTimeout(1100);
  await bub.locator('button[data-a="chatUndo"]').click();
  expect(await page.evaluate((id) => S.tasks.find((y) => y.id === id).deleted, t.id)).toBe(true);
  // historische Registrierungen sind nie Maßnahmen-Kennzahl
  expect(await page.evaluate(() => measureCreate({ title: "Test", metric: "reg_hist" }).measure.metric)).toBeNull();
});

test("Zusammenspiel: Maßnahme → Auswertung am Prüftermin → Monatsrückblick → Erfahrung im Gedächtnis → nächste Beratung berücksichtigt sie", async ({ page }) => {
  const { calls } = await setupVoice(page, { freigaben: { aufgaben: true, gedaechtnis: true }, chat: () => ({ response: REC }) });
  const id = await page.evaluate(async () => {
    const m = S.metrics.find((x) => x.key === "noshow");
    addVal(m.id, { date: addDays(today(), -20), value: 6, status: "confirmed", src: "manual" });
    const t = measureCreate({ title: "Erinnerung am Vortag als Story", metric: "noshow", checkAt: today() });
    t.measure.baseline = { value: 6, date: addDays(today(), -20) };
    t.measure.start = addDays(today(), -20);
    addVal(m.id, { date: today(), value: 2, status: "confirmed", src: "manual" });
    await save();
    return t.id;
  });
  // Prüftermin erreicht → Befund „Maßnahme auswerten“
  expect(await page.evaluate((id) => findings().some((f) => f.id === "ms-" + id), id)).toBe(true);
  await page.evaluate(async (id) => (finishMeasure(id, "wirksam"), await save()), id);
  // Auswertung landet als Erfahrung im Gedächtnis (ab 2.17: nicht als „Entscheidung“ des Gründers), mit der Maßnahme verknüpft
  const mem = await page.evaluate((id) => memLive().find((m) => m.measureId === id), id);
  expect(mem).toMatchObject({ art: "erfahrung", status: "estimate", title: "Hat gewirkt: Erinnerung am Vortag als Story" });
  expect(mem.result).toContain("keine bewiesene Ursache");
  expect(await page.evaluate((id) => memArt(memLive().find((m) => m.measureId === id)), id)).toBe("erfahrung");
  // Monatsrückblick (aktueller Monat) zeigt die Wirkung, schlägt sie aber nicht ein zweites Mal fürs Gedächtnis vor
  await page.evaluate(() => monthReviewSheet(today().slice(0, 7)));
  await expect(page.locator("#sheet")).toContainText("Hat gewirkt");
  await expect(page.locator("#sheet")).toContainText("Erinnerung am Vortag als Story");
  await expect(page.locator('#sheet button[data-a="chatMemXSave"]')).toHaveCount(0);
  await page.click('#sheet button[data-a="close"]');
  // ältere Einträge (vor 2.17) gelten ebenfalls als Erfahrung, nicht als Entscheidung
  expect(await page.evaluate(() => memArt({ cat: "Entscheidung", title: "Maßnahme: Alt", reason: "Maßnahmenkontrolle", status: "estimate" }))).toBe("erfahrung");
  expect(await page.evaluate(() => memArt({ cat: "Ziele", title: "KI-Wochenanalyse 1.3.2026", src: "ki-aufgabe", status: "estimate" }))).toBe("erkenntnis");
  // nächste Beratung: Erfahrung und Ergebnis gehen an die KI
  await page.click('nav button[data-id="ai"]');
  await page.click('button[data-a="chatNew"]');
  await ask(page, "Was empfiehlst du, damit weniger Leute absagen?");
  const sys = calls.inputs[0].messages[0].content;
  expect(sys).toMatch(/Erinnerung am Vortag als Story: hat gewirkt|Hat gewirkt: Erinnerung am Vortag/);
});

test("Antworten von Claude/ChatGPT einlesen: Empfehlungen, Erkenntnisse und Annahmen als Einschätzung; nur Angekreuztes; Dubletten aussortiert", async ({ page }) => {
  await setupVoice(page, { ki: false });
  await page.evaluate(async () => {
    S.memory.push({ id: uid(), cat: "Marketing", art: "empfehlung", title: "Kooperation mit dem Sportverein im Viertel testen", text: "", status: "estimate", active: true, private: false, date: today(), createdAt: 1 });
    await save();
  });
  await page.click('nav button[data-id="ai"]');
  await page.click('button[data-a="kiTab"][data-id="auftraege"]');
  await page.locator('[data-a="tpl"][data-id="strat"]').click();
  await page.fill("#ans", "Kurzfazit: Die Anmeldungen schwanken stark zwischen den Terminen.\n1. [Empfehlung] Kooperation mit dem Sportverein im Viertel testen.\n2. [Empfehlung] Feste Patenschaften für Neue einführen, damit der Erstbesuch leichter fällt.\n[Annahme] Vermutlich sagen viele ab, weil sie niemanden kennen.\nWas fehlt: Absagegründe.");
  await page.click('button[data-a="ansMem"]');
  const cards = page.locator("#sheet .mx");
  await expect(cards).toHaveCount(3); // Dublette (Sportverein) aussortiert
  await expect(page.locator("#sheet")).toContainText("Feste Patenschaften für Neue einführen");
  await cards.nth(2).uncheck();
  await page.click('#sheet button[data-a="chatMemXSave"]');
  const L = await page.evaluate(() => memLive().filter((m) => /aus einer Antwort von/.test(m.reason)).map((m) => [m.art, m.status, m.title]));
  expect(L).toHaveLength(2);
  for (const [, st] of L) expect(st).toBe("estimate"); // nie als bestätigte Fakten
  expect(L.map((x) => x[0]).sort()).toEqual(["empfehlung", "erkenntnis"]);
});

test("Langzeit-Trend: schleichender Rückgang über 60–120 Tage wird erkannt; nicht doppelt zu kurzfristigen Befunden; historische Registrierungen nie", async ({ page }) => {
  await setupVoice(page, { ki: false });
  const ids = await page.evaluate(async () => {
    const m = (k) => S.metrics.find((x) => x.key === k);
    for (const x of S.metrics) x.entries = [];
    for (const [d, v] of [[-90, 10], [-38, 8], [-8, 7], [-1, 7]]) addVal(m("reg_week").id, { date: addDays(today(), d), value: v, status: "confirmed", src: "manual" });
    for (const [d, v] of [[-300, 500], [-200, 100]]) addVal(m("reg_hist").id, { date: addDays(today(), d), value: v, status: "old", src: "manual" });
    await save();
    return findings().map((f) => f.id + " | " + f.title);
  });
  expect(ids.find((x) => x.startsWith("m-lt-reg_week"))).toMatch(/Neue Registrierungen pro Woche: -30 % seit/);
  expect(ids.some((x) => x.includes("reg_hist"))).toBe(false); // weder Trend noch „nur früherer Stand“
  expect(ids.some((x) => x.startsWith("m-7-reg_week") || x.startsWith("m-tr-reg_week"))).toBe(false);
  // kurzfristiger Befund vorhanden → kein zusätzlicher Langzeit-Befund
  const ids2 = await page.evaluate(async () => (addVal(S.metrics.find((x) => x.key === "reg_week").id, { date: today(), value: 3, status: "confirmed", src: "manual" }), findings().map((f) => f.id)));
  expect(ids2).toContain("m-7-reg_week");
  expect(ids2).not.toContain("m-lt-reg_week");
});

test("Monatsrückblick (ab 2.36 unter „Mehr“); Vormonat; leere Monate ehrlich als leer", async ({ page }) => {
  await setupVoice(page, { ki: false });
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="monthRv"]');
  await expect(page.locator("#sheet h1")).toContainText("Monatsrückblick");
  // Testdaten enthalten Entscheidungen im Januar 2026 → dort nicht leer; Dezember 2025 ist leer
  await page.click('#sheet button[data-a="monthPrev"]');
  await expect(page.locator("#sheet")).toContainText("Testentscheidung Gamma");
  await page.click('#sheet button[data-a="monthPrev"]');
  await expect(page.locator("#sheet h1")).toContainText("12/2025");
  await expect(page.locator("#sheet")).toContainText("noch keine ausgewerteten Maßnahmen");
});

/* ---------- Schritt 5: Störungsmeldung an Claude ---------- */
const BASE = "http://127.0.0.1:4173";
async function incSetup(browser) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), BASE);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date("2026-03-02T09:00:00"));
  await seed(page, { state: v2State() });
  const tk = await page.evaluate(async () => (await taskSetup()).token);
  return { ctx, page, tk };
}
const pnow = (page) => page.evaluate(() => Date.now()); // Uhr der Seite (fest), auch für die Claude-Seite
const later = async (page, min) => page.evaluate((min) => Date.now() + min * 60e3, min).then((t) => page.clock.setFixedTime(new Date(t)));

test("Störung: erst bei Fortbestehen gemeldet, nur technische Angaben; Claude holt genau diese Meldung, meldet zurück; danach keine erneute Bearbeitung", async ({ browser }) => {
  const { ctx, page, tk } = await incSetup(browser);
  // ab 2.47: „storage.save“ repariert die App zuerst selbst (erneut speichern + Speicherprüfung) und meldet ihn nur, wenn
  // das zweimal ohne Wirkung bleibt (tests/autonomie-2470.spec.mjs). Für den Meldeweg an Claude daher ein Speicherfehler
  // ohne sicheres Reparaturverfahren – gleiche Komponente, gleicher Katalogeintrag.
  await page.evaluate(() => logEvent("error", "storage.load", "QuotaExceededError beim Speichern (künstlich)"));
  await page.evaluate(() => runCycle("test"));
  expect(await alarm(BASE, tk, await pnow(page))).toBeNull(); // einmal gesehen: noch nicht gemeldet
  await later(page, 31);
  await page.evaluate(() => logEvent("error", "storage.load", "QuotaExceededError beim Speichern (künstlich)"));
  const r = await page.evaluate(() => runCycle("test"));
  expect(r.steps[0].note).toContain("Störung an Claude gemeldet");
  const a = await alarm(BASE, tk, await pnow(page));
  expect(a).toMatchObject({ art: "err", titel: "Fehler „storage.load“" });
  expect(a.details).toContain("QuotaExceededError");
  const out = await page.evaluate(() => kvGet("task-config"));
  expect(out.lastOut).toBeGreaterThan(0);
  // nur technische Angaben (keine Gedächtnis-, Aufgaben- oder Kennzahleninhalte in der Meldung)
  // ab 2.21 zusätzlich „analyse“: ausschließlich Angaben aus dem festen Ursachenkatalog (Baustein B)
  // ab 2.46 zusätzlich „auftrag“: vollständiger Reparaturauftrag – ebenfalls nur technische Angaben (Fehlercode, Komponente, Katalog)
  expect(Object.keys(a).sort()).toEqual(["analyse", "art", "auftrag", "details", "gemeldet", "id", "seit", "titel", "version"]);
  expect(a.auftrag).toMatchObject({ fehlerkennung: "err:storage.load", komponente: "Gerätespeicher (js/core.js)", prioritaet: "hoch", wiederkehrend: false, bisherigeVersuche: [] });
  expect(Object.keys(a.auftrag).sort()).toEqual(["abschluss", "anforderungen", "bisherigeVersuche", "diagnose", "erwartet", "fehlerkennung", "grenzen", "komponente", "prioritaet", "regressionstests", "tatsaechlich", "version", "versionAktuell", "wiederkehrend", "zeitpunkt", "zusammenhang"]);
  const kat = await page.evaluate((id) => URSACHEN.find((u) => u.id === id), a.analyse.katalog);
  expect(a.analyse).toMatchObject({ katalog: "speicher", ursache: kat.titel, pruefung: kat.pruefung, vorschlag: kat.vorschlag, risiko: kat.risiko, rueckweg: kat.rueckweg });
  expect(a.analyse.moeglich).toEqual(kat.ursachen.slice(0, 4));
  expect(Object.keys(a.analyse).sort()).toEqual(["freigabe", "katalog", "moeglich", "pruefung", "risiko", "rueckweg", "ursache", "vorschlag"]);
  // Befund für den Gründer: nichts zu tun
  expect(await page.evaluate(() => findings().find((f) => f.id === "sys-inc").action)).toContain("Du musst nichts tun");
  // Claude meldet zurück → die Meldung ist sofort nicht mehr offen (auch bevor die App sie abholt)
  await melden(BASE, "stoerung", true, a.id + ": Ursache gefunden, Korrektur auf Zweig claude/stoerung-test (Pull Request zur Freigabe)", tk);
  expect(await alarm(BASE, tk, await pnow(page))).toBeNull();
  await later(page, 5);
  const r2 = await page.evaluate(() => runCycle("test"));
  expect(r2.steps[0].note).toContain("Störungsmeldung von Claude beantwortet");
  expect(await alarm(BASE, tk, await pnow(page))).toBeNull(); // aus dem Auftrag entfernt
  await nav(page, "more");
  await page.click('button[data-a="auto"]');
  // ab 2.46: Rückmeldung ohne Zweig dieser Kennung und ohne Testergebnis ist unvollständig – keine Reparatur bewiesen
  await expect(page.locator("#incList")).toContainText("Rückmeldung von Claude unvollständig");
  await expect(page.locator("#incList")).toContainText("Testergebnis");
  // Fehler tritt weiter auf (vor dem Update): innerhalb von 24 h keine neue Meldung
  await later(page, 60);
  await page.evaluate(() => logEvent("error", "storage.load", "QuotaExceededError beim Speichern (künstlich)"));
  await page.evaluate(() => runCycle("test"));
  expect(await alarm(BASE, tk, await pnow(page))).toBeNull();
  await ctx.close();
});

test("Störung: Begrenzungen – einzelne Laufzeitfehler nie, gehäufte schon; höchstens eine Meldung je 6 Stunden und 3 je Woche; je Störung einmal in 7 Tagen; behoben nach 24 h", async ({ browser }) => {
  const { ctx, page, tk } = await incSetup(browser);
  const sent = async () => (await kv(page, "incident-state")).sent.length;
  await page.evaluate(() => (logEvent("error", "js.error", "TypeError a"), logEvent("error", "js.error", "TypeError b")));
  await page.evaluate(() => runCycle("test"));
  expect(await sent()).toBe(0); // zwei Laufzeitfehler: kein Alarm
  await page.evaluate(() => logEvent("error", "js.error", "TypeError c"));
  await page.evaluate(() => runCycle("test"));
  expect(await sent()).toBe(1); // gehäuft (≥ 3 in 24 h): sofort
  // weitere schwere Störung kurz danach: wird beobachtet, aber erst nach 6 Stunden gemeldet
  await page.evaluate(() => logEvent("error", "render", "Ansicht konnte nicht aufgebaut werden"));
  await page.evaluate(() => runCycle("test"));
  await later(page, 40);
  await page.evaluate(() => logEvent("error", "render", "Ansicht konnte nicht aufgebaut werden"));
  await page.evaluate(() => runCycle("test"));
  expect(await sent()).toBe(1);
  await later(page, 6 * 60);
  await page.evaluate(() => (logEvent("error", "render", "Ansicht konnte nicht aufgebaut werden"), logEvent("error", "js.error", "TypeError d")));
  await page.evaluate(() => runCycle("test"));
  expect(await sent()).toBe(2); // render jetzt; js.error nicht erneut (7 Tage)
  const st = await kv(page, "incident-state");
  expect(st.items["err:js.error"].sentAt).toBeLessThan(st.items["err:render"].sentAt);
  // nicht mehr aufgetreten: behoben NUR mit bestandener Funktionsprüfung (ab 2.27, Vorgabe des Gründers) – die Ansicht
  // lässt sich prüfen (alle Hauptansichten probeweise erzeugt), gehäufte Laufzeitfehler nicht: sie bleiben unbestätigt
  await later(page, 25 * 60);
  await page.evaluate(() => ((LOG.length = 0), runCycle("test")));
  const st2 = await kv(page, "incident-state");
  expect(st2.items["err:render"].resolvedAt).toBeGreaterThan(0);
  expect(st2.items["err:render"].bestaetigt).toContain("Hauptansichten");
  expect(st2.items["err:js.error"].resolvedAt).toBeUndefined();
  expect(st2.sent.length).toBe(2);
  // Obergrenze: höchstens 3 Meldungen in 7 Tagen
  for (const code of ["storage.load", "storage.corrupt", "migration.safety"]) {
    await later(page, 7 * 60);
    await page.evaluate((c) => (logEvent("error", c, "künstlich"), runCycle("test")), code);
    await later(page, 31);
    await page.evaluate((c) => (logEvent("error", c, "künstlich"), runCycle("test")), code);
  }
  expect((await kv(page, "incident-state")).sent.length).toBe(3);
  expect(await page.evaluate(() => ACTIONS.filter((a) => a.name === "incident.report").length)).toBe(3);
  await ctx.close();
});

test("Wochenbericht (ab 2.17): einmal je Woche oben auf der Startseite; nach erneutem Öffnen nicht erneut; Daten unverändert; nächste Woche wieder", async ({ page }) => {
  await setupVoice(page, { ki: false });
  await page.click('nav button[data-id="home"]');
  await expect(page.locator("#wrNew")).toBeVisible();
  await expect(page.locator("#wrNew")).toContainText("Dein Wochenbericht");
  await page.click('#wrNew button[data-a="report"]');
  await expect(page.locator("#sheet h1")).toContainText("Wochenbericht");
  await page.click('#sheet button[data-a="close"]');
  // Vermerk je Gerät; Unternehmensdaten bleiben unverändert; nächste Woche wieder fällig
  const st = await page.evaluate(async () => ({ seen: await kvGet("report-seen"), key: "wr-" + weekKey(today()), sug: Object.keys(S.suggest || {}).filter((k) => k.startsWith("wr-")), due: await weeklyAutoDue(), next: await weeklyAutoDue(S, addDays(today(), 7)) }));
  expect(st.seen).toBe(st.key);
  expect(st.sug).toEqual([]);
  expect(st.due).toBeNull();
  expect(st.next).toMatch(/^wr-/);
  await page.reload();
  await page.waitForFunction(() => window.VL_READY);
  await page.click('nav button[data-id="home"]');
  await expect(page.locator("#wrNew")).toHaveCount(0);
});

test("Erinnerung (ab 2.17): fällige Maßnahme ohne Kennzahl → „selbst einschätzen“ oben bei den Empfehlungen, direkt mit Ja/Unklar/Nein; Ergebnis als Erfahrung", async ({ page }) => {
  await setupVoice(page, { ki: false });
  const id = await page.evaluate(async () => {
    const t = measureCreate({ title: "Neue Begrüßungsrunde ausprobieren", metric: null, checkAt: addDays(today(), -8) });
    await save();
    return t.id;
  });
  const f = await page.evaluate((id) => findings().find((x) => x.id === "ms-" + id), id);
  expect(f).toMatchObject({ sev: 2, title: "Maßnahme selbst einschätzen: Neue Begrüßungsrunde ausprobieren" });
  expect(f.why[0]).toContain("seit 8 Tagen offen");
  await page.click('nav button[data-id="home"]');
  const card = page.locator(".card.rec", { hasText: "Maßnahme selbst einschätzen" });
  await expect(card).toBeVisible();
  await card.locator('button[data-a="msrOut"][data-v="unklar"]').click();
  await expect(page.locator(".card.rec", { hasText: "Maßnahme selbst einschätzen" })).toHaveCount(0);
  const r = await page.evaluate((id) => ({ t: S.tasks.find((x) => x.id === id).measure.outcome, m: memLive().find((m) => m.measureId === id) }), id);
  expect(r.t).toBe("unklar");
  expect(r.m).toMatchObject({ art: "erfahrung", title: "Wirkung unklar: Neue Begrüßungsrunde ausprobieren" });
  // Maßnahme MIT Kennzahl: normale Auswertung, erst nach einer Woche Verzug dringlicher
  const sev = await page.evaluate(() => {
    const a = measureCreate({ title: "Mit Kennzahl", metric: "noshow", checkAt: today() });
    const b = measureCreate({ title: "Mit Kennzahl spät", metric: "noshow", checkAt: addDays(today(), -9) });
    const F = findings();
    return [F.find((x) => x.id === "ms-" + a.id).sev, F.find((x) => x.id === "ms-" + b.id).sev];
  });
  expect(sev).toEqual([1, 2]);
});

test("Störung (Prüfung 2.17): nur aufeinanderfolgende Beobachtungen zählen; Speicher voll → Meldung geht trotzdem hinaus", async ({ browser }) => {
  const { ctx, page, tk } = await incSetup(browser);
  // Synchronisierungsfehler bei einem Start, beim nächsten Start (2 Tage später) in Ordnung, danach wieder gestört
  const scan = (bad) => page.evaluate(async (bad) => {
    SYNC_STATE = bad ? { error: "Server 503", last: Date.now() - 3 * 864e5, since: 1, devices: 2 } : { error: null, last: Date.now(), since: 1, devices: 2 };
    return (await incidentUpdate()).sent.length;
  }, bad);
  expect(await scan(true)).toBe(0);
  await later(page, 2 * 24 * 60);
  expect(await scan(false)).toBe(0);
  await later(page, 2 * 24 * 60);
  expect(await scan(true)).toBe(0); // nicht aufeinanderfolgend → noch keine Meldung
  await later(page, 45);
  expect(await scan(true)).toBe(1); // jetzt anhaltend
  // Speicher voll: Zustand lässt sich nicht speichern, die Meldung wird dennoch veröffentlicht
  await later(page, 7 * 60);
  const r = await page.evaluate(async () => {
    // Speicher voll nur für den Störungszustand nachbilden (IndexedDB lehnt das Schreiben ab)
    const orig = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, k) {
      if (k === "incident-state" || (v && v.k === "incident-state")) throw new DOMException("voll", "QuotaExceededError");
      return orig.apply(this, arguments);
    };
    // ab 2.47: Speicherfehler ohne sicheres Reparaturverfahren („storage.save“ würde zuerst selbst repariert)
    logEvent("error", "storage.load", "QuotaExceededError (künstlich)");
    logEvent("error", "storage.load", "QuotaExceededError (künstlich) erneut");
    const x = await incidentAuto(() => taskPublish());
    IDBObjectStore.prototype.put = orig;
    return x;
  });
  expect(r).toContain("Störung an Claude gemeldet");
  expect((await alarm(BASE, tk, await pnow(page))).titel).toMatch(/storage\.load|Synchronisierung/);
  await ctx.close();
});
