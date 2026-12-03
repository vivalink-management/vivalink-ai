// Selbstreparatur ab 2.26 (docs/SELBSTREPARATUR.md, Ausbau Nr. 2 und 4): risikoarme, interne Korrekturen ohne Mitwirkung
// des Gründers – jeweils protokolliert („repair.technik“), ohne Datenänderung, mit Rückweg.
// - Hängende Verbindung der Synchronisierung endet nach einer Zeitgrenze (vorher: blockiert bis zum nächsten App-Start).
// - Hängengebliebener Durchgang wird erkannt, zurückgesetzt und neu gestartet; der alte Durchgang stört danach nicht.
// - Nach Updates: veraltete eigene Offline-Speicher werden entfernt; Testversion, fremde und neuere bleiben unberührt;
//   ohne Speicher der aktuellen Version bleibt der neueste ältere als Offline-Rückfall.
// Nur künstliche Daten, lokaler Test-Server.
import { test, expect } from "@playwright/test";
import { ready, state, guard } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const BASE = "http://127.0.0.1:4173";
async function device(browser, name, { sw = "block" } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: sw });
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), BASE);
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(name + ": " + e.message));
  await p.goto("/");
  await ready(p);
  await p.evaluate(
    async ([s, name]) => {
      S = s;
      S.dev = "dev-" + name;
      migrate();
      await save();
    },
    [v2State(), name],
  );
  return p;
}

test("Hängende Verbindung: Synchronisierung endet nach der Zeitgrenze als vorübergehender Netzfehler und läuft danach wieder", async ({ browser }) => {
  const A = await device(browser, "iPhone");
  expect((await A.evaluate(() => syncCreate())).ok).toBe(true);
  const r = await A.evaluate(async () => {
    SYNC_NET_MS = 400;
    const f0 = window.fetch;
    // Server antwortet nie (Funkloch) – respektiert aber den Abbruch wie ein echter Browser
    window.fetch = (u, o) =>
      String(u).includes("/v1/vault/")
        ? new Promise((_, no) => o && o.signal && o.signal.addEventListener("abort", () => no(new DOMException("aborted", "AbortError"))))
        : f0(u, o);
    const t = Date.now();
    const x = await syncOnce();
    const ms = Date.now() - t;
    window.fetch = f0;
    return { x, ms, busy: SYNC.busy, kind: SYNC.errorKind };
  });
  expect(r.x.ok).toBe(false);
  expect(r.x.error).toContain("Zeitüberschreitung");
  expect(r.kind).toBe("netz"); // vorübergehend – keine Störungsmeldung als Programmfehler
  expect(r.busy).toBe(false);
  expect(r.ms).toBeLessThan(5000);
  expect((await A.evaluate(() => syncOnce())).ok).toBe(true);
  expect(A.errors).toEqual([]);
});

test("Hängengebliebener Durchgang: wird zurückgesetzt, neu gestartet und protokolliert; der alte Durchgang stört danach nicht", async ({ browser }) => {
  const A = await device(browser, "iPhone");
  expect((await A.evaluate(() => syncCreate())).ok).toBe(true);
  const r = await A.evaluate(async () => {
    SYNC_HANG_MS = 300;
    const f0 = window.fetch;
    let loslassen;
    const halt = new Promise((r) => (loslassen = r));
    let erste = true;
    window.fetch = async (u, o) => {
      if (erste && String(u).includes("/v1/vault/")) {
        erste = false;
        await halt; // dieser Durchgang hängt (z. B. Speicher oder Verschlüsselung blockiert)
      }
      return f0(u, o);
    };
    const alt = syncOnce();
    await new Promise((r) => setTimeout(r, 500));
    const x = { id: "t-nach-haenger", title: "Nach dem Hänger angelegt", prio: "mittel", area: "App", due: "", done: false };
    touch(x);
    S.tasks.push(x);
    await save();
    const neu = await syncOnce();
    const busyNachNeu = SYNC.busy;
    loslassen();
    const altR = await alt;
    window.fetch = f0;
    return { neu, altR, busyNachNeu, busy: SYNC.busy, err: SYNC.error, akt: ACTIONS.filter((a) => a.name === "repair.technik").map((a) => [a.by, a.ok, a.detail]), log: LOG.some((e) => e.code === "sync.haenger") };
  });
  expect(r.neu.ok, JSON.stringify(r.neu)).toBe(true);
  expect(r.altR.ok).toBe(false);
  expect(r.busyNachNeu).toBe(false);
  expect(r.busy).toBe(false);
  expect(r.err).toBe(null); // der alte Durchgang überschreibt den Zustand des neuen nicht
  expect(r.akt).toEqual([["auto", true, "Hängende Synchronisierung zurückgesetzt"]]);
  expect(r.log).toBe(true);
  // Daten vollständig angekommen (zweites Gerät)
  const B = await device(browser, "iPad");
  const rec = await A.evaluate(() => writeRecovery());
  expect((await B.evaluate((k) => syncRecover(k), rec)).ok).toBe(true);
  expect((await state(B)).tasks.some((t) => t.id === "t-nach-haenger")).toBe(true);
  expect([...A.errors, ...B.errors]).toEqual([]);
});

test("Automatische Synchronisierung bei hängendem Durchgang: setzt zurück statt endlos zu warten", async ({ browser }) => {
  const A = await device(browser, "iPhone");
  expect((await A.evaluate(() => syncCreate())).ok).toBe(true);
  await A.evaluate(() => {
    SYNC_HANG_MS = 300;
    SYNC.busy = true;
    SYNC.startedAt = Date.now() - 1000;
    SYNC.running = new Promise(() => {});
    SYNC.release = null;
    syncSoon(10);
  });
  await expect.poll(() => A.evaluate(() => ACTIONS.some((a) => a.name === "repair.technik")), { timeout: 10000 }).toBe(true);
  await expect.poll(() => A.evaluate(() => !SYNC.busy && !SYNC.error && !!SYNC.last), { timeout: 10000 }).toBe(true);
  expect(A.errors).toEqual([]);
});

test("Laufende (nicht hängende) Synchronisierung wird nicht zurückgesetzt", async ({ browser }) => {
  const A = await device(browser, "iPhone");
  expect((await A.evaluate(() => syncCreate())).ok).toBe(true);
  const r = await A.evaluate(async () => {
    const f0 = window.fetch;
    let erste = true;
    window.fetch = async (u, o) => {
      if (erste && o && o.method === "PUT" && String(u).includes("/v1/vault/")) {
        erste = false;
        await new Promise((r) => setTimeout(r, 1200));
      }
      return f0(u, o);
    };
    const a = syncOnce();
    await new Promise((r) => setTimeout(r, 200));
    const b = await syncOnce();
    const ar = await a;
    window.fetch = f0;
    return { a: ar.ok, b: b.ok, rep: ACTIONS.some((x) => x.name === "repair.technik") };
  });
  expect(r).toEqual({ a: true, b: true, rep: false });
});

test("Selbstprüfung nach Update: veraltete eigene Offline-Speicher entfernt, andere unberührt; ohne aktuellen bleibt ein Rückfall", async ({ page }) => {
  const g = await guard(page);
  await page.goto("/");
  await ready(page);
  const r = await page.evaluate(async () => {
    const leer = async () => Promise.all((await caches.keys()).map((k) => caches.delete(k)));
    const anlegen = async (L) => {
      for (const k of L) await (await caches.open(k)).put("/x", new Response("x"));
    };
    await leer();
    const cur = "vivalink-" + APP_VERSION;
    await anlegen(["vivalink-2.0.0", "vivalink-2.24.0", "vivalink-test-2.0.0", "fremd-1.0.0", "vivalink-99.0.0", cur]);
    const a = await updateSelfCheck(1000);
    const nachA = (await caches.keys()).sort();
    await leer();
    await anlegen(["vivalink-2.0.0", "vivalink-2.24.0", "vivalink-2.3.0"]);
    const b = await updateSelfCheck(20000);
    const nachB = (await caches.keys()).sort();
    await leer();
    return { cur, a, nachA, b, nachB, akt: ACTIONS.filter((x) => x.name === "repair.technik").length, langsam: LOG.some((e) => e.code === "start.langsam") };
  });
  expect(r.a.removed.sort()).toEqual(["vivalink-2.0.0", "vivalink-2.24.0"]);
  expect(r.nachA).toEqual([r.cur, "fremd-1.0.0", "vivalink-99.0.0", "vivalink-test-2.0.0"].sort());
  expect(r.a.slow).toBe(false);
  expect(r.b.kept).toBe("vivalink-2.24.0"); // Update läuft: neuester älterer Speicher bleibt als Offline-Rückfall
  expect(r.nachB).toEqual(["vivalink-2.24.0"]);
  expect(r.b.slow).toBe(true);
  expect(r.langsam).toBe(true);
  expect(r.akt).toBe(2);
  expect(g.errors).toEqual([]);
  expect(g.external).toEqual([]);
});

test("Selbstprüfung läuft nach dem Start von selbst und ändert keine Daten", async ({ page }) => {
  const g = await guard(page);
  await page.addInitScript(() => {
    window.__st = [];
    const o = setTimeout;
    window.setTimeout = (f, ms, ...a) => o(f, ms === 8000 ? 50 : ms, ...a); // Wartezeit nach dem Start im Test verkürzt
  });
  await page.goto("/");
  await ready(page);
  const vorher = JSON.stringify(await state(page));
  await page.evaluate(async () => {
    for (const k of ["vivalink-1.0.0", "vivalink-" + APP_VERSION]) await (await caches.open(k)).put("/x", new Response("x"));
  });
  await page.reload();
  await ready(page);
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).includes("vivalink-1.0.0")), { timeout: 10000 }).toBe(false);
  expect(await page.evaluate(async () => (await caches.keys()).includes("vivalink-" + APP_VERSION))).toBe(true);
  expect(JSON.stringify(await state(page))).toBe(vorher);
  expect(g.errors).toEqual([]);
});

// Freigabe 2.26.0 (Gründer): Beim Neustart eines Synchronisierungsvorgangs dürfen keine parallelen Schreibvorgänge,
// Datenverluste oder doppelten Einträge entstehen. Der abgelöste Durchgang hängt hier unmittelbar vor dem Hochladen.
for (const wo of ["GET", "PUT"])
  test(`Abgelöster Durchgang (hängt bei ${wo}) schreibt nach dem Neustart nicht mehr; keine Verluste, keine Doppelten`, async ({ browser }) => {
    const A = await device(browser, "iPhone");
    expect((await A.evaluate(() => syncCreate())).ok).toBe(true);
    const r = await A.evaluate(async (wo) => {
      SYNC_HANG_MS = 300;
      const f0 = window.fetch;
      let loslassen;
      const halt = new Promise((r) => (loslassen = r));
      let gehalten = false,
        nachLoslassen = 0,
        losgelassen = false;
      const puts = [];
      window.fetch = async (u, o) => {
        const m = (o && o.method) || "GET";
        const vault = String(u).includes("/v1/vault/");
        if (vault && losgelassen && !gehalten) nachLoslassen++;
        if (vault && m === wo && !gehalten && !losgelassen) {
          gehalten = true;
          await halt;
          gehalten = false;
        }
        const res = await f0(u, o);
        if (vault && m === "PUT") puts.push(res.status);
        return res;
      };
      const x1 = { id: "t-vor", title: "Vor dem Hänger", prio: "mittel", area: "App", due: "", done: false };
      touch(x1);
      S.tasks.push(x1);
      await save();
      const alt = syncOnce();
      await new Promise((r) => setTimeout(r, 600));
      const x2 = { id: "t-nach", title: "Nach dem Hänger", prio: "mittel", area: "App", due: "", done: false };
      touch(x2);
      S.tasks.push(x2);
      await save();
      const neu = await syncOnce();
      const putsVorLoslassen = puts.length;
      losgelassen = true;
      loslassen();
      const altR = await alt;
      window.fetch = f0;
      const ids = S.tasks.map((t) => t.id);
      return { neu: neu.ok, altR, putsVorLoslassen, puts, nachLoslassen, doppelt: ids.length - new Set(ids).size };
    }, wo);
    expect(r.neu).toBe(true);
    expect(r.altR.ok).toBe(false);
    // Der abgelöste Durchgang stellt nach dem Loslassen keine weitere Anfrage mehr (kein zweiter Schreibversuch);
    // eine bereits laufende Anfrage (PUT) wird vom Server über die Versionsprüfung abgewiesen.
    expect(r.nachLoslassen).toBe(0);
    if (wo === "PUT") expect(r.puts.slice(r.putsVorLoslassen)).toEqual([409]);
    else expect(r.puts.length).toBe(r.putsVorLoslassen);
    expect(r.doppelt).toBe(0);
    const B = await device(browser, "iPad");
    const rec = await A.evaluate(() => writeRecovery());
    expect((await B.evaluate((k) => syncRecover(k), rec)).ok).toBe(true);
    const tb = (await state(B)).tasks;
    for (const id of ["t-vor", "t-nach"]) expect(tb.filter((t) => t.id === id).length).toBe(1);
    expect(tb.length).toBe(new Set(tb.map((t) => t.id)).size);
    expect([...A.errors, ...B.errors]).toEqual([]);
  });

// Vorgaben des Gründers (03.12.2026) für den weiteren Ausbau: begrenzte Versuche, verständliche Störungsmeldung bei
// wiederholtem Misserfolg, „behoben“ nur nach bestandener Funktionsprüfung, alles protokolliert.
test("Begrenzt: höchstens 3 Zurücksetzungen in 24 h; danach Störungsmeldung statt Endlosschleife; gilt über Neustart; Erfolg setzt zurück", async ({ browser }) => {
  const A = await device(browser, "iPhone");
  expect((await A.evaluate(() => syncCreate())).ok).toBe(true);
  const r = await A.evaluate(async () => {
    SYNC_HANG_MS = 300;
    const f0 = window.fetch;
    window.fetch = (u, o) => (String(u).includes("/v1/vault/") ? Promise.reject(new TypeError("offline (künstlich)")) : f0(u, o));
    const haenge = () => Object.assign(SYNC, { busy: true, startedAt: Date.now() - 1000, running: new Promise(() => {}), release: null });
    const ergebnisse = [];
    for (let i = 0; i < 4; i++) {
      haenge();
      ergebnisse.push((await syncOnce()).error);
    }
    const busy = SYNC.busy;
    const meldung = incidentScan().find((f) => f.key === "err:repair.fehlschlag");
    window.fetch = f0;
    return { ergebnisse, busy, meldung, fehlschlag: LOG.filter((e) => e.code === "repair.fehlschlag").length, akt: ACTIONS.filter((a) => a.name === "repair.technik").map((a) => a.ok) };
  });
  expect(r.ergebnisse.slice(0, 3).every((e) => /offline|Netz|künstlich/i.test(e))).toBe(true);
  expect(r.ergebnisse[3]).toContain("wiederholt hängen");
  expect(r.busy).toBe(true); // 4. Mal nicht mehr zurückgesetzt
  expect(r.meldung.title).toBe("Automatische Reparatur mehrfach erfolglos");
  expect(r.meldung.detail).toContain("App einmal vollständig schließen");
  expect(r.fehlschlag).toBe(1);
  expect(r.akt).toEqual([true, true, true, false]);
  // über einen Neustart hinweg gespeichert
  await A.reload();
  await ready(A);
  await expect.poll(() => A.evaluate(() => (REPAIR.versuche["sync.haenger"] || []).length)).toBe(3);
  // erfolgreiche Synchronisierung setzt die Zählung zurück
  expect((await A.evaluate(() => syncOnce())).ok).toBe(true);
  expect(await A.evaluate(() => [(REPAIR.versuche["sync.haenger"] || []).length, !!REPAIR.gesperrt["sync.haenger"], REPAIR.ok > 0])).toEqual([0, false, true]);
  expect(A.errors).toEqual([]);
});

test("Begrenzt: Offline-Speicher, die sich nicht entfernen lassen – 3 Versuche, dann ausgesetzt und Störungsmeldung", async ({ page }) => {
  const g = await guard(page);
  await page.goto("/");
  await ready(page);
  const r = await page.evaluate(async () => {
    await (await caches.open("vivalink-" + APP_VERSION)).put("/x", new Response("x"));
    await (await caches.open("vivalink-1.0.0")).put("/x", new Response("x"));
    const d0 = caches.delete.bind(caches);
    caches.delete = async () => false; // Löschen schlägt fehl (z. B. Speicher gesperrt)
    const L = [];
    for (let i = 0; i < 4; i++) L.push(await updateSelfCheck(1000));
    caches.delete = d0;
    const danach = await updateSelfCheck(1000); // weiterhin gesperrt (24 h): kein weiterer Versuch
    return { aus: L.map((x) => !!x.ausgesetzt), danach: !!danach.ausgesetzt, f: LOG.filter((e) => e.code === "repair.fehlschlag").length, scan: incidentScan().some((f) => f.title === "Automatische Reparatur mehrfach erfolglos"), noch: (await caches.keys()).includes("vivalink-1.0.0") };
  });
  expect(r.aus).toEqual([false, false, false, true]);
  expect(r.danach).toBe(true);
  expect(r.f).toBe(1);
  expect(r.scan).toBe(true);
  expect(r.noch).toBe(true);
  expect(g.errors).toEqual([]);
});

test("Störungsmeldung gilt nur nach bestandener Funktionsprüfung als behoben – nie allein wegen ihres Alters", async ({ browser }) => {
  const A = await device(browser, "iPhone");
  expect((await A.evaluate(() => syncCreate())).ok).toBe(true);
  const r = await A.evaluate(async () => {
    LOG.length = 0;
    const t = Date.now();
    const neu = (key, sentAt) => ({ key, first: t - 3600e3, last: t, seen: 0, sentAt, ackAt: 0, ack: null, id: "x" + key.length, title: key, detail: "künstlich" });
    INC = { items: { "err:sync.intern": neu("err:sync.intern", t), "err:js.error": neu("err:js.error", 0) }, sent: [] };
    const st = (k) => (INC.items[k] ? (INC.items[k].resolvedAt ? "behoben: " + INC.items[k].bestaetigt : "offen") : "entfernt");
    const H = 3600e3,
      T = 864e5;
    await incidentUpdate(t + 2 * H);
    const a = [st("err:sync.intern"), st("err:js.error")]; // noch keine erfolgreiche Synchronisierung danach
    await incidentUpdate(t + 10 * T);
    const b = [st("err:sync.intern"), st("err:js.error")]; // 10 Tage alt: weiterhin nicht behoben
    const html = incidentHtml(INC, t + 10 * T);
    const s = await syncOnce(); // Funktionsprüfung: Synchronisierung danach erfolgreich
    await incidentUpdate(t + 10 * T + H);
    const c = [st("err:sync.intern"), st("err:js.error")];
    await incidentUpdate(t + 31 * T);
    const d = [st("err:js.error")];
    return { a, b, c, d, html, s: s.ok, log: LOG.filter((e) => /^incident\./.test(e.code)).map((e) => e.code) };
  });
  expect(r.a).toEqual(["offen", "offen"]);
  expect(r.b).toEqual(["offen", "offen"]);
  expect(r.html).toContain("Behebung noch nicht durch eine Funktionsprüfung bestätigt");
  expect(r.html).not.toContain("✅");
  expect(r.s).toBe(true);
  expect(r.c).toEqual(["behoben: Synchronisierung danach erfolgreich", "offen"]);
  expect(r.d).toEqual(["entfernt"]); // nach 30 Tagen aus der Liste – ausdrücklich ohne Behebungsvermerk
  expect(r.log).toEqual(["incident.behoben", "incident.abgelaufen"]);
});
