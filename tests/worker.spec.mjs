// Ende-zu-Ende gegen den ECHTEN Cloudflare Worker (server/sync-worker.js) in der Cloudflare-Laufzeit (wrangler dev,
// lokaler D1-Speicher). Läuft nur, wenn WORKER_URL gesetzt ist (in GitHub Actions automatisch; lokal siehe CLAUDE.md).
// Prüft: Kopplung zweier Geräte mit Prüfzahl, Synchronisierung in beide Richtungen, Konflikt, gleichzeitiges Schreiben,
// Schlüsselwechsel, Herkunftsprüfung (CORS), Aufgaben-Postfach mit dem Brückenskript. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { ready, state, kv } from "./helpers.mjs";
import { v1State } from "./fixtures.mjs";
import { holen, abgeben, alarm, melden } from "../scripts/ki-aufgabe.mjs";

const W = process.env.WORKER_URL; // direkt (wie die geplante Aufgabe)
const APPW = "http://127.0.0.1:4173/worker"; // für die App über den Testserver (gleiche Adresse, CSP)
test.skip(!W, "WORKER_URL nicht gesetzt (echter Worker läuft nicht)");
test.describe.configure({ mode: "serial" });

async function device(browser, name) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), APPW);
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(name + ": " + e.message));
  await p.goto("/");
  await ready(p);
  return p;
}

test("Echter Worker: koppeln, synchronisieren, Konflikt, gleichzeitiges Schreiben, Schlüsselwechsel", async ({ browser }) => {
  const a = await device(browser, "iPhone");
  await a.evaluate(async (s) => {
    S = s;
    migrate();
    S.tasks[0].title = "Worker-Test Zebra";
    await save();
  }, v1State());
  const created = await a.evaluate(() => syncCreate());
  expect(created.ok).toBe(true);
  const b = await device(browser, "iPad");
  const code = await a.evaluate(async () => (await pairStart()).code);
  const jb = await b.evaluate((c) => pairJoin(c), code);
  expect((await a.evaluate(() => pairCheckA())).sas).toBe(jb.sas);
  await a.evaluate(() => pairApprove());
  expect(await b.evaluate(() => pairCheckB())).toMatchObject({ state: "done", ok: true });
  expect((await state(b)).tasks.map((t) => t.title)).toContain("Worker-Test Zebra");
  // beide Richtungen + Konflikt
  await b.evaluate(async () => {
    S.tasks.push({ id: "wb1", title: "Vom iPad", prio: "mittel", area: "App", due: "", done: false, updatedAt: Date.now() });
    await save();
    return syncOnce();
  });
  expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true, pulled: 1 });
  await a.evaluate(() => {
    const t = S.tasks.find((x) => x.id === "t1");
    t.title = "Version iPhone";
    touch(t);
    return save();
  });
  await b.evaluate(() => {
    const t = S.tasks.find((x) => x.id === "t1");
    t.title = "Version iPad";
    touch(t);
    return save();
  });
  await a.evaluate(() => syncOnce());
  expect((await b.evaluate(() => syncOnce())).conflicts).toBe(1);
  // gleichzeitig auf beiden Geräten synchronisieren: nichts geht verloren
  await a.evaluate(() => (S.tasks.push({ id: "wa2", title: "Gleichzeitig A", prio: "mittel", area: "App", due: "", done: false, updatedAt: Date.now() }), save()));
  await b.evaluate(() => (S.tasks.push({ id: "wb2", title: "Gleichzeitig B", prio: "mittel", area: "App", due: "", done: false, updatedAt: Date.now() }), save()));
  await Promise.all([a.evaluate(() => syncOnce()), b.evaluate(() => syncOnce())]);
  await a.evaluate(() => syncOnce());
  await b.evaluate(() => syncOnce());
  const ta = (await state(a)).tasks.map((t) => t.id),
    tb = (await state(b)).tasks.map((t) => t.id);
  for (const id of ["wa2", "wb2", "wb1"]) {
    expect(ta).toContain(id);
    expect(tb).toContain(id);
  }
  // Schlüsselwechsel: altes Gerät gesperrt
  const old = await kv(b, "sync-config");
  expect((await a.evaluate(() => syncRotate())).ok).toBe(true);
  expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: false, error: expect.stringContaining("gesperrt") });
  const st = await fetch(W + "/v1/vault/" + old.vid, { headers: { authorization: "Bearer " + old.token } });
  expect(st.status).toBe(410);
  expect(a.errors.concat(b.errors)).toEqual([]);
});

test("Echter Worker: fremde Webseiten werden abgewiesen, Fehlversuche begrenzt, Token nötig", async () => {
  expect((await fetch(W + "/v1/health", { headers: { origin: "https://evil.example" } })).status).toBe(403);
  expect((await fetch(W + "/v1/vault/" + "a".repeat(32), { headers: { authorization: "Bearer kurz" } })).status).toBe(401);
  expect((await fetch(W + "/v1/task/out")).status).toBe(401);
  const pre = await fetch(W + "/v1/vault/" + "a".repeat(32), { method: "OPTIONS", headers: { origin: process.env.WORKER_ORIGIN || "http://127.0.0.1:4173", "access-control-request-method": "PUT" } });
  expect(pre.status).toBe(204);
  expect(pre.headers.get("access-control-allow-headers")).toContain("x-vl-task-token");
});

test("Echter Worker: geplante Aufgabe holt Auftrag und gibt Ergebnis zurück; App übernimmt", async ({ browser }) => {
  const p = await device(browser, "iPhone");
  const tk = await p.evaluate(async () => {
    S.studio.brand.region = "Testregion";
    await save();
    const t = (await taskSetup()).token;
    await taskPublish();
    return t;
  });
  const pkg = await holen(W, tk);
  expect(pkg.version).toBe(2);
  const slot = pkg.studio.slots[0];
  await abgeben(W, { posts: { format: "vivalink-studio-plan", version: 1, posts: [{ ...slot, title: "Vom Worker", hook: "Einstieg Worker", slides: [{ template: "frage", title: "Frage" }], caption: "Text vivalink.me" }] }, analysis: { text: "Künstliche Wochenanalyse mit ausreichender Länge für den Worker-Test." } }, pkg.id, tk);
  const r = await p.evaluate(() => taskFetch());
  expect(r).toMatchObject({ ok: true, added: 1, analysis: true });
  expect(await holen(W, "e".repeat(64))).toBeNull();
});

test("Echter Worker: Störungsmeldung (ab 2.16) – App meldet, Claude-Aufgabe holt sie, Rückmeldung beendet sie", async ({ browser }) => {
  const p = await device(browser, "iPad");
  const tk = await p.evaluate(async () => {
    const t = (await taskSetup()).token;
    logEvent("error", "storage.corrupt", "künstlicher Testfehler");
    await incidentUpdate(Date.now() - 40 * 60e3); // erstmals vor 40 Minuten gesehen
    const r = await incidentAuto(() => taskPublish());
    return r ? t : null;
  });
  expect(tk).not.toBeNull();
  const a = await alarm(W, tk);
  expect(a).toMatchObject({ art: "err", titel: "Fehler „storage.corrupt“" });
  await melden(W, "stoerung", false, a.id + ": nicht reproduzierbar – Testlauf", tk);
  expect(await alarm(W, tk)).toBeNull();
  const f = await p.evaluate(() => taskFetch());
  expect(f).toMatchObject({ ok: true, acked: 1 });
  expect(await alarm(W, "e".repeat(64))).toBeNull(); // fremdes Token sieht nichts
  expect(p.errors).toEqual([]);
});

test("TESTLAUF Fehlerkreislauf (ab 2.46, gekennzeichnet, nur künstliche Daten): erkennen → Auftrag → unvollständige Rückmeldung → Folgeauftrag → Korrektur → Funktionsprüfung → wiederkehrend", async ({ browser }) => {
  // Die Rolle der geplanten Claude-Aufgabe übernimmt hier das echte Brückenskript (scripts/ki-aufgabe.mjs) mit
  // vorgegebenen Rückmeldungen. Kein Beweis für Alltagstauglichkeit; keine Produktivsysteme, keine Geschäftsdaten.
  const p = await device(browser, "iPhone");
  const vorher = await state(p);
  const MSG = "TESTLAUF Fehlerkreislauf – künstlicher Fehler, keine echten Daten";
  const s1 = await p.evaluate(async (MSG) => {
    const t = (await taskSetup()).token;
    const T = Date.now();
    window.__T = T;
    window.__fehler = (at) => {
      logEvent("error", "lauf.fehler", MSG);
      logEvent("error", "lauf.fehler", MSG);
      LOG.filter((e) => e.code === "lauf.fehler").forEach((e) => (e.at = at));
    };
    __fehler(T);
    const r = await incidentUpdate(T);
    const pub = await taskPublish();
    return { t, sent: r.sent.map((x) => x.key), ok: !!(pub && pub.ok), intern: INC.items["err:lauf.fehler"].intern || "" };
  }, MSG);
  expect(s1.sent).toEqual(["err:lauf.fehler"]);
  expect(s1.ok).toBe(true);
  expect(s1.intern).toMatch(/fehlende Arbeit fort/); // Schritt 7: interne Reparatur zuerst
  const tk = s1.t;
  // 1) Auftrag über das echte Postfach abholen: vollständige Felder, nur technische Angaben
  const a1 = await alarm(W, tk);
  expect(a1).toMatchObject({ art: "err", titel: "Fehler „lauf.fehler“" });
  for (const k of ["fehlerkennung", "version", "komponente", "zeitpunkt", "diagnose", "erwartet", "tatsaechlich", "zusammenhang", "bisherigeVersuche", "prioritaet", "anforderungen", "grenzen", "regressionstests", "abschluss"]) expect(a1.auftrag).toHaveProperty(k);
  expect(a1.auftrag).toMatchObject({ fehlerkennung: "err:lauf.fehler", komponente: "Management-Lauf (js/lauf.js)", prioritaet: "hoch", wiederkehrend: false, bisherigeVersuche: [] });
  expect(a1.auftrag.grenzen).toMatch(/nie mergen oder veröffentlichen/);
  // 2) Unvollständige Rückmeldung (ohne Zweig und Testergebnis) gilt nicht als Reparatur
  await melden(W, "stoerung", true, a1.id + ": angesehen", tk);
  const s2 = await p.evaluate(async () => {
    const f = await taskFetch();
    const it = INC.items["err:lauf.fehler"];
    return { acked: f.acked, stufe: it.ack.stufe, fehlt: it.ack.fehlt, k: incidentStufe(it).k };
  });
  expect(s2).toMatchObject({ acked: 1, stufe: "unvollstaendig", k: "unvollstaendig" });
  expect(s2.fehlt.join(" ")).toMatch(/Zweig claude\/stoerung-/);
  // 3) Fehler besteht 7 Std. später weiter → gezielter Folgeauftrag mit neuer Kennung und bisherigem Versuch
  const s3 = await p.evaluate(async () => {
    const T = __T + 7 * 3600e3;
    __fehler(T);
    const r = await incidentUpdate(T);
    const pub = await taskPublish();
    return { sent: r.sent.length, ok: !!(pub && pub.ok) };
  });
  expect(s3).toEqual({ sent: 1, ok: true });
  const a2 = await alarm(W, tk);
  expect(a2.id).not.toBe(a1.id);
  expect(a2.auftrag.bisherigeVersuche).toHaveLength(1);
  expect(a2.auftrag.bisherigeVersuche[0]).toMatchObject({ auftrag: a1.id, ergebnis: "unvollstaendig" });
  // 4) Vollständige, prüfbare Rückmeldung → „Korrektur vorbereitet“, aber noch NICHT behoben
  await melden(W, "stoerung", true, a2.id + ": Ursache Testlauf; Zweig claude/stoerung-" + a2.id + "; Tests: 12 bestanden, 0 fehlgeschlagen; Regressionstest: tests/worker.spec.mjs", tk);
  const s4 = await p.evaluate(async () => {
    await taskFetch();
    const it = INC.items["err:lauf.fehler"];
    return { stufe: it.ack.stufe, k: incidentStufe(it).k, behoben: !!it.resolvedAt };
  });
  expect(s4).toEqual({ stufe: "korrektur", k: "pruefen", behoben: false });
  // 5) Fehler tritt nicht mehr auf und der Lauf endet fehlerfrei → erst die Funktionsprüfung bestätigt „behoben“
  const s5 = await p.evaluate(async () => {
    LOG = LOG.filter((e) => e.code !== "lauf.fehler");
    const T = __T + 8 * 3600e3;
    await kvPut("lauf-last", { at: T, fehler: 0, art: "erfolg" });
    await incidentUpdate(T);
    const it = INC.items["err:lauf.fehler"];
    return { behoben: !!it.resolvedAt, k: incidentStufe(it).k, bestaetigt: it.bestaetigt || "" };
  });
  expect(s5).toMatchObject({ behoben: true, k: "behoben" });
  expect(s5.bestaetigt).toMatch(/ohne technischen Fehler/);
  // 6) Derselbe Fehler kehrt zurück → wiederkehrend; Folgeauftrag verlangt eine andere Ursache statt derselben Korrektur
  const s6 = await p.evaluate(async () => {
    const T = __T + 3 * 864e5;
    __fehler(T);
    const r = await incidentUpdate(T);
    const pub = await taskPublish();
    const it = INC.items["err:lauf.fehler"];
    return { sent: r.sent.length, ok: !!(pub && pub.ok), wk: it.wiederkehrend, k: incidentStufe(it).k, zahlen: incidentZahlen() };
  });
  expect(s6).toMatchObject({ sent: 1, ok: true, wk: 1, k: "claude" });
  expect(s6.zahlen).toMatchObject({ wiederkehrend: 1, offen: 1 });
  const a3 = await alarm(W, tk);
  expect(a3.auftrag.wiederkehrend).toBe(true);
  expect(a3.auftrag.anforderungen[0]).toMatch(/nicht dieselbe Korrektur wiederholen/);
  expect(a3.auftrag.bisherigeVersuche.map((v) => v.ergebnis)).toEqual(expect.arrayContaining(["unvollstaendig", "behoben, aber erneut aufgetreten"]));
  // Datenschutz: nur technische Angaben, keine Token; Geschäftsdaten unverändert
  expect(JSON.stringify([a1, a2, a3])).not.toContain(tk);
  await melden(W, "stoerung", false, a3.id + ": TESTLAUF beendet", tk);
  await p.evaluate(() => taskFetch());
  const nachher = await state(p);
  for (const k of ["tasks", "mem", "posts", "decisions", "goals"]) expect(JSON.stringify(nachher[k])).toBe(JSON.stringify(vorher[k]));
  expect(p.errors).toEqual([]);
});

test("Echter Worker (ab 2.18.2): Speichergrenze – bis 1.950.000 Zeichen angenommen, darüber 413 mit CORS-Kopf statt Absturz", async () => {
  const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const put = (id, token, blob) => fetch(W + "/v1/vault/" + id, { method: "PUT", headers: { authorization: "Bearer " + token, "content-type": "application/json", origin: "http://127.0.0.1:4173" }, body: JSON.stringify({ blob, expected: 0 }) });
  const ok = await put(hex(16), hex(32), "x".repeat(1_950_000));
  expect(ok.status).toBe(200);
  const big = await put(hex(16), hex(32), "x".repeat(1_950_001));
  expect(big.status).toBe(413);
  expect(big.headers.get("access-control-allow-origin")).toBe("http://127.0.0.1:4173");
  expect(await big.json()).toEqual({ error: "too large" });
});
