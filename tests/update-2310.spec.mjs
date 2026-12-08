// 2.31.0 (Datenversion 7, Entscheidungen): veröffentlichter Stand 2.29.2 (Originalcode, tests/fixtures/legacy-v2292) → 2.31 →
// Rückbau 2.29.2 → 2.31 mit Service Worker. Alle Daten (einschließlich Finanzen), Kopplungen und Schlüssel bleiben erhalten;
// Sicherheitskopie vor dem Update; Entscheidungen überstehen den Rückbau unverändert (2.29.2 lässt die unbekannte Liste in Ruhe)
// und das Zusammenführen mit einem Gerät, das noch 2.29.2 hat. Nur künstliche Daten; nichts geht an echte Server.
import { test, expect } from "@playwright/test";
import { APP, SCHEMA } from "./version.mjs";
import { spawn } from "node:child_process";
import { ready, reloadReady, state, freePort, abgeschottet } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const V2292 = "tests/fixtures/legacy-v2292";
const procs = [];
function serve(port, root) {
  const p = spawn(process.execPath, ["tests/server.mjs"], { env: { ...process.env, PORT: String(port), ...(root ? { ROOT: root } : {}) }, stdio: "ignore" });
  procs.push(p);
  return expect.poll(async () => (await fetch(`http://127.0.0.1:${port}/`).catch(() => null))?.status ?? 0, { timeout: 10_000 }).toBe(200).then(() => p);
}
async function stop(p) {
  if (!p || p.exitCode !== null || p.signalCode) return;
  await new Promise((r) => {
    p.once("exit", r);
    p.kill();
  });
}
test.afterEach(async () => {
  while (procs.length) await stop(procs.pop());
});
const KV = ["sync-config", "kpi-config", "ki-config", "voice-config", "kpi-parallel"];
const kvAll = (page) => page.evaluate(async (K) => Object.fromEntries(await Promise.all(K.map(async (k) => [k, await kvGet(k)]))), KV);
const keep = (s) => ({ memory: s.memory, tasks: s.tasks, chats: s.chats, chatMsgs: s.chatMsgs, metrics: s.metrics, meetup: s.meetup, grants: s.grants, fin: s.fin });

test.describe("mit Service Worker", () => {
  test.use({ serviceWorkers: "allow" });
  test("2.29.2 → 2.31–2.33 → Rückbau 2.29.2 → 2.31–2.33: alle Daten, Kopplungen, Schlüssel, Finanzen, Entscheidungen, wiederkehrende Aufgaben, Zeitbedarf und Finanz-Entwürfe bleiben erhalten", async ({ page }) => {
    test.setTimeout(150_000);
    const port = await freePort();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await abgeschottet(page.context(), port); // keine echten Server
    let srv = await serve(port, V2292);
    const switchTo = async (root, v) => {
      await stop(srv);
      srv = await serve(port, root);
      await reloadReady(page);
      await expect.poll(() => page.evaluate(() => APP_VERSION), { timeout: 15_000 }).toBe(v);
    };
    await page.goto(`http://127.0.0.1:${port}/`);
    await ready(page);
    expect(await page.evaluate(() => APP_VERSION)).toBe("2.29.2");
    await page.evaluate(async (s) => kvPut("state", s), v2State());
    await reloadReady(page);
    await page.evaluate(async () => {
      const m = (k) => S.metrics.find((x) => x.key === k);
      addVal(m("reg_total").id, { date: "2026-12-01", value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
      S.fin.push(cleanFin({ id: "fi-a", art: "stand", betrag: 1000, datum: "2026-12-01", updatedAt: Date.now() }));
      const c = newChat("Chat aus 2.29.2");
      for (let i = 0; i < 6; i++) addMsg(c, { role: i % 2 ? "assistant" : "user", text: "Nachricht " + i + " äöü" });
      S.tasks.push({ id: "t-2292", title: "Aufgabe aus 2.29.2", prio: "hoch", area: "App", due: "2026-12-10", done: false, updatedAt: Date.now() });
      await kvPut("sync-config", { vid: "a".repeat(32), token: "b".repeat(64), mk: "c2VjcmV0LXRlc3Qta2V5LW9ubHktZm9yLXRlc3RzLTEyMw==", kv: 1, version: 7, last: Date.now() - 26 * 36e5, devices: { iPad: { at: 1 } }, recoveryAt: Date.now() });
      await kvPut("kpi-config", { token: "d".repeat(64), since: 1, last: Date.now(), fails: 0, lastError: null, format: 2 });
      await kvPut("ki-config", { token: "e".repeat(64), since: 1 });
      await kvPut("voice-config", { on: true });
      await kvPut("kpi-parallel", [{ at: Date.now(), ok: true, fehler: [], unerklaert: [], incomplete: false, comparison: [] }]);
      await save();
    });
    const before = await state(page);
    expect(before.v).toBe(6);
    const kvBefore = await kvAll(page);

    // → 2.31: Datenversion 7, Sicherheitskopie des Stands 6, alles erhalten
    await switchTo(null, APP);
    let s = await state(page);
    expect(s.v).toBe(SCHEMA);
    expect(SCHEMA).toBe(8); // ab 2.33: Datenversion 8 (Finanz-Entwürfe aus Belegen)
    expect(keep(s)).toEqual(keep(before));
    expect(s.dec).toEqual([]);
    expect(s.belege).toEqual([]);
    expect((await page.evaluate(() => kvGet("safety-v6"))).data.tasks).toEqual(before.tasks);
    for (const k of KV) expect((await kvAll(page))[k], k).toEqual(kvBefore[k]);
    expect(await page.evaluate(() => syncSelfTest())).toMatch(/^OK/);
    // Entscheidungen anlegen
    await page.evaluate(async () => {
      S.dec.push(cleanDec({ id: "de-a", titel: "Zweites Format?", kriterien: [{ n: "Wirkung", g: 5 }], optionen: [{ n: "Nein", p: [2] }, { n: "Ja", p: [5], einmalig: 300, monatlich: 100, ertrag: { v: 50, e: 250, g: 450 } }], pruefAm: "2027-03-01", updatedAt: Date.now() }));
      S.dec.push(cleanDec({ id: "de-b", titel: "Preis", status: "entschieden", gewaehlt: 0, optionen: [{ n: "bleibt" }, { n: "höher" }], updatedAt: Date.now() }));
      // ab 2.32: wiederkehrende Aufgabe, abgehakt → Folgeaufgabe (neue optionale Felder rep/wdhNext)
      const w = { id: "t-wdh", title: "Monatsabschluss", prio: "mittel", area: "App", due: "2026-12-31", after: "", done: true, doneAt: Date.now(), rep: "monat", updatedAt: Date.now() };
      S.tasks.push(w);
      taskRepeat(w, S, "2026-12-08");
      // ab 2.33: Finanz-Entwurf aus Beleg (Angaben unbekannt) und Aufgabe mit Zeitbedarf
      S.belege.push(cleanBeleg({ id: "be-a", quelle: "email", ref: "ag-1", titel: "Rechnung", kategorie: "rechnung", datum: "2026-12-01", updatedAt: Date.now() }));
      S.tasks.push({ id: "t-min", title: "Mit Zeitbedarf", prio: "mittel", area: "App", due: "", after: "", done: false, min: 45, updatedAt: Date.now() });
      await save();
    });
    const v231 = await state(page);

    // Rückbau auf 2.29.2: App startet, alles erhalten, Entscheidungsliste bleibt unangetastet im Gerätespeicher
    await switchTo(V2292, "2.29.2");
    s = await state(page);
    expect(keep(s)).toEqual(keep(v231));
    expect(s.dec).toEqual(v231.dec);
    expect(s.belege).toEqual(v231.belege); // 2.29.2 lässt die unbekannte Liste unverändert
    expect(s.tasks.find((t) => t.id === "t-min").min).toBe(45);
    // 2.29.2 kennt keine Wiederholung, behält die Felder aber unverändert
    const wdh = s.tasks.find((t) => t.id === "t-wdh");
    expect(wdh).toMatchObject({ rep: "monat", wdhNext: expect.any(String) });
    expect(s.tasks.find((t) => t.id === wdh.wdhNext)).toMatchObject({ rep: "monat", due: "2027-01-31", done: false });
    for (const k of KV) expect((await kvAll(page))[k], k).toEqual(kvBefore[k]);
    // 2.29.2 arbeitet weiter (Aufgabe anlegen, speichern) – Entscheidungen bleiben
    // 2.29.2 führt Daten eines 2.31-Geräts zusammen (Synchronisierung): ignoriert die Entscheidungsliste, verliert nichts
    const old = await page.evaluate(async (inc) => {
      S.tasks.push({ id: "t-rueck", title: "Aufgabe im Rückbau", prio: "mittel", area: "App", due: "", done: false, updatedAt: Date.now() });
      inc.dec.push({ id: "de-fremd", titel: "Vom anderen Gerät", updatedAt: Date.now() });
      const rep = mergeInto(S, cleanIncoming(inc, null));
      await save();
      return { dec: S.dec.length, conflicts: rep.conflicts };
    }, v231);
    expect(old).toEqual({ dec: 2, conflicts: 0 });
    const vOld = await state(page);

    // wieder 2.31: Rückbau-Änderungen und Entscheidungen erhalten; Daten eines 2.29.2-Geräts (ohne Entscheidungsliste) löschen nichts
    await switchTo(null, APP);
    s = await state(page);
    expect(s.v).toBe(SCHEMA);
    expect(keep(s)).toEqual(keep(vOld));
    expect(s.dec).toEqual(v231.dec);
    expect(s.belege).toEqual(v231.belege);
    expect(s.tasks.some((t) => t.id === "t-rueck")).toBe(true);
    const merged = await page.evaluate((inc) => {
      delete inc.dec; // Gerät mit 2.29.2 überträgt keine Entscheidungsliste
      delete inc.belege;
      mergeInto(S, cleanIncoming(inc, null));
      return [...S.dec.map((r) => r.id).sort(), ...S.belege.map((r) => r.id)];
    }, vOld);
    expect(merged).toEqual(["de-a", "de-b", "be-a"]);
    // Entscheidungsansicht arbeitet mit den erhaltenen Daten
    expect(await page.evaluate(() => decAnalyse(S.dec.find((d) => d.id === "de-a")).empf.n)).toBe("Ja");
    for (const k of KV) expect((await kvAll(page))[k], k).toEqual(kvBefore[k]);
    expect(errors).toEqual([]);
  });
});
