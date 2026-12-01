// Synchronisierung mit großen Datenmengen (ab 2.18.1). Ursache des Fehlers „Maximum call stack size exceeded“ auf dem
// iPhone (01.12.2026): Die Base64-Kodierung der verschlüsselten Daten übergab jedes Byte als eigenes Funktionsargument
// (String.fromCharCode(...bytes)). Safari/WebKit erlaubt höchstens 65.536 Argumente, Chromium etwa 120.000 – sobald die
// verschlüsselten Daten (v. a. KI-Chats) größer waren, scheiterte jede Synchronisierung. Der Fehler steckte seit 2.5 im Code.
// In Chromium wird die WebKit-Grenze hier exakt nachgebildet; in GitHub Actions laufen die Tests zusätzlich in echtem WebKit.
// Nur künstliche Daten, lokaler Test-Server (Ende-zu-Ende verschlüsselt).
import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { ready, reloadReady, freePort } from "./helpers.mjs";
import { APP } from "./version.mjs";
import { v2State } from "./fixtures.mjs";

const LEGACY = [
  ["2.17.1", "tests/fixtures/legacy-v2171"],
  ["2.18.0", "tests/fixtures/legacy-v2180"],
];
const WEBKIT_ARGS = 65536;
/* WebKit-Grenze für Funktionsargumente in Chromium nachbilden (gleiche Meldung wie auf dem iPhone) */
const webkitLimit = (max) => {
  const orig = Function.prototype.apply;
  const fcc = String.fromCharCode;
  String.fromCharCode = function () {
    if (arguments.length > max)
      throw new RangeError("Maximum call stack size exceeded.");
    return orig.call(fcc, String, arguments);
  };
};

const procs = [];
function serve(port, root, db) {
  const p = spawn(process.execPath, ["tests/server.mjs"], {
    env: {
      ...process.env,
      PORT: String(port),
      ...(root ? { ROOT: root } : {}),
      ...(db ? { VAULT_DB: db } : {}),
    },
    stdio: "ignore",
  });
  procs.push(p);
  return expect
    .poll(
      async () =>
        (await fetch(`http://127.0.0.1:${port}/`).catch(() => null))?.status ??
        0,
      { timeout: 10_000 },
    )
    .toBe(200)
    .then(() => p);
}
async function stop(p) {
  if (!p || p.exitCode !== null || p.signalCode) return;
  await new Promise((r) => {
    p.once("exit", r);
    p.kill();
  });
}
const ctxs = []; // eigene Browser-Kontexte: nach jedem Test schließen (sonst synchronisieren sie im nächsten Test weiter)
test.afterEach(async () => {
  while (ctxs.length) await ctxs.pop().close().catch(() => {});
  while (procs.length) await stop(procs.pop());
});

async function device(browser, name, base) {
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    baseURL: base,
  });
  ctxs.push(ctx);
  await ctx.addInitScript(webkitLimit, WEBKIT_ARGS);
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), base);
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(name + ": " + e.message));
  await p.goto("/");
  await ready(p);
  return p;
}
async function pairDevices(a, b) {
  const code = await a.evaluate(async () => (await pairStart()).code);
  const jb = await b.evaluate((c) => pairJoin(c), code);
  const ca = await a.evaluate(() => pairCheckA());
  expect(ca.sas).toBe(jb.sas);
  expect((await a.evaluate(() => pairApprove())).ok).toBe(true);
  return b.evaluate(() => pairCheckB());
}
async function twoDevices(browser, base) {
  const a = await device(browser, "iPhone", base);
  await a.evaluate(async (s) => {
    S = s;
    migrate();
    await save();
    return syncCreate();
  }, v2State());
  const b = await device(browser, "iPad", base);
  expect(await pairDevices(a, b)).toMatchObject({ state: "done", ok: true });
  return { a, b };
}
/* Realistisch große Daten: lange KI-Chats (Umlaute, Emojis, Sonderzeichen), Gedächtnis, Aufgaben */
const grow = (p, tag, chats = 5, per = 70) =>
  p.evaluate(
    async ([tag, chats, per]) => {
      const zufall = (n) => b64(crypto.getRandomValues(new Uint8Array(n))).slice(0, n);
      const satz =
        "Größere Testantwort über Meetups, Auslastung und Kundenbindung – äöüß € „Zitat“ 😀🎉 <b>&amp;</b> \\ \" ' ";
      for (let c = 0; c < chats; c++) {
        const ch = newChat(tag + " Chat " + c);
        for (let i = 0; i < per; i++)
          addMsg(ch, {
            role: i % 2 ? "assistant" : "user",
            // Zufallsanteil: bleibt auch mit Komprimierung (ab 2.18.2) weit über der WebKit-Grenze
            text:
              (tag + " " + c + "/" + i + ": ").padEnd(40, ".") +
              satz.repeat(4) +
              zufall(1000),
          });
      }
      for (let i = 0; i < 60; i++) {
        const m = {
          ...S.memory[1],
          id: uid(),
          title: tag + " Erinnerung " + i,
          text: satz.repeat(3),
          supersedes: undefined,
        };
        touch(m);
        S.memory.push(m);
      }
      const t = { ...S.tasks[0], id: uid(), title: tag + " Aufgabe" };
      touch(t);
      S.tasks.push(t);
      await save();
      return JSON.stringify(syncData()).length;
    },
    [tag, chats, per],
  );
const summary = (p) =>
  p.evaluate(() => ({
    chats: S.chats
      .filter((c) => !c.deleted)
      .map((c) => c.title)
      .sort(),
    msgs: S.chatMsgs.filter((m) => !m.deleted).length,
    memory: S.memory.map((m) => m.title).sort(),
    tasks: S.tasks.map((t) => t.title).sort(),
    open: S.conflicts.filter((c) => !c.resolved).length,
  }));

test("Kodierung: byte-gleich wie bisher (Format unverändert), große Daten in beide Richtungen, WebKit-Grenze nie überschritten", async ({
  page,
}) => {
  await page.addInitScript(webkitLimit, WEBKIT_ARGS);
  await page.goto("/");
  await ready(page);
  const r = await page.evaluate(() => {
    const old = (u8) => btoa(String.fromCharCode(...u8)); // bis 2.18.0 (nur für kleine Daten zulässig)
    const rand = (n) => {
      const u = new Uint8Array(n);
      for (let i = 0; i < n; i += 65536)
        crypto.getRandomValues(u.subarray(i, Math.min(n, i + 65536)));
      return u;
    };
    const same = [
      0,
      1,
      2,
      3,
      B64_CHUNK - 1,
      B64_CHUNK,
      B64_CHUNK + 1,
      20000,
      30000,
    ].every((n) => {
      const u = rand(n);
      return b64(u) === old(u);
    });
    const round = [65536, 65537, 120000, 300000, 2_000_000].every((n) => {
      const u = rand(n);
      const back = unb64(b64(u));
      return back.length === n && back.every((x, i) => x === u[i]);
    });
    let oldFails = "";
    try {
      old(new Uint8Array(65537));
    } catch (e) {
      oldFails = e.message;
    }
    return { same, round, oldFails, self: syncSelfTest() };
  });
  expect(r.same).toBe(true);
  expect(r.round).toBe(true);
  expect(r.oldFails).toContain("Maximum call stack size exceeded"); // Nachbildung trifft die iPhone-Meldung
  expect(r.self).toMatch(/^OK/);
});

test("iPhone und iPad mit großen Datenmengen: hin und zurück, getrennte Änderungen werden verlustfrei zusammengeführt", async ({
  browser,
}, info) => {
  test.setTimeout(120_000);
  const port = await freePort();
  await serve(port);
  const { a, b } = await twoDevices(browser, `http://127.0.0.1:${port}`);
  const sizeA = await grow(a, "iPhone");
  expect(sizeA).toBeGreaterThan(350_000);
  const ra = await a.evaluate(() => syncOnce());
  expect(ra).toMatchObject({ ok: true, pushed: true });
  expect(await a.evaluate(() => SYNC.size)).toBeGreaterThan(4 * WEBKIT_ARGS); // weit über beiden Browser-Grenzen
  const rb = await b.evaluate(() => syncOnce());
  expect(rb).toMatchObject({ ok: true });
  // beide Geräte ändern unabhängig (wie nach einem Tag ohne Synchronisierung) – auch das iPad mit großen Daten
  await grow(b, "iPad", 2, 40);
  await a.evaluate(async () => {
    const t = S.tasks.find((x) => x.title === "iPhone Aufgabe");
    t.done = true;
    touch(t);
    await save();
  });
  expect(await b.evaluate(() => syncOnce())).toMatchObject({
    ok: true,
    pushed: true,
  });
  expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  const [sa, sb] = [await summary(a), await summary(b)];
  expect(sa).toEqual(sb);
  expect(sa.open).toBe(0);
  expect(sa.chats.filter((t) => t.startsWith("iPhone")).length).toBe(5);
  expect(sa.chats.filter((t) => t.startsWith("iPad")).length).toBe(2);
  expect(sa.memory.filter((t) => /Erinnerung/.test(t)).length).toBe(120);
  expect(sa.tasks).toEqual(
    expect.arrayContaining([
      "iPhone Aufgabe",
      "iPad Aufgabe",
      "Testaufgabe Eins",
    ]),
  );
  expect(
    await b.evaluate(
      () => S.tasks.find((x) => x.title === "iPhone Aufgabe").done,
    ),
  ).toBe(true);
  // Befund und Diagnose: keine Störung
  for (const p of [a, b]) {
    expect(
      await p.evaluate(() => loadSyncState().then(() => syncFinding())),
    ).toBeNull();
    expect(await p.evaluate(async () => (await runChecks()).synccodec)).toMatch(
      /^OK .*zuletzt übertragen \d+ KB/,
    );
  }
  expect([...a.errors, ...b.errors]).toEqual([]);
});

for (const [LV, ROOT] of LEGACY)
  test(`Nachweis und Behebung: ${LV} scheitert bei großen Daten mit der iPhone-Meldung; nach dem Update synchronisieren beide Geräte ohne Datenverlust`, async ({
    browser,
  }, info) => {
    test.setTimeout(150_000);
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const db = info.outputPath("tresor.sqlite"); // Tresor bleibt beim Update erhalten (wie der echte Server)
    let srv = await serve(port, ROOT, db);
    const { a, b } = await twoDevices(browser, base);
    expect(await a.evaluate(() => APP_VERSION)).toBe(LV);
    const before = await a.evaluate(() => kvGet("sync-config"));
    await grow(a, "iPhone");
    const fail = await a.evaluate(() => syncOnce());
    expect(fail.ok).toBe(false);
    expect(fail.error).toContain("Maximum call stack size exceeded"); // genau die Meldung vom iPhone
    // iPad ändert in der Zwischenzeit (kleine Daten: gelingt auch mit 2.17.1)
    await b.evaluate(async () => {
      const t = {
        ...S.tasks[0],
        id: uid(),
        title: "iPad Aufgabe während der Störung",
      };
      touch(t);
      S.tasks.push(t);
      await save();
    });
    expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
    // Update auf die korrigierte Version (gleiche Adresse, gleicher Gerätespeicher)
    await stop(srv);
    srv = await serve(port, null, db);
    for (const p of [a, b]) {
      await reloadReady(p);
      await expect.poll(() => p.evaluate(() => APP_VERSION)).toBe(APP);
    }
    // Kopplung und Schlüssel unverändert, nichts neu koppeln
    const after = await a.evaluate(() => kvGet("sync-config"));
    expect({
      vid: after.vid,
      token: after.token,
      mk: after.mk,
      kv: after.kv,
    }).toEqual({
      vid: before.vid,
      token: before.token,
      mk: before.mk,
      kv: before.kv,
    });
    expect(await a.evaluate(() => S.chatMsgs.length)).toBe(350); // Daten des iPhones sind erhalten
    expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true });
    expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
    expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true });
    const [sa, sb] = [await summary(a), await summary(b)];
    expect(sa).toEqual(sb);
    expect(sa.open).toBe(0);
    expect(sa.msgs).toBe(350);
    expect(sa.tasks).toEqual(
      expect.arrayContaining([
        "iPhone Aufgabe",
        "iPad Aufgabe während der Störung",
      ]),
    );
    expect([...a.errors, ...b.errors]).toEqual([]);
  });

test.describe("Früherkennung", () => {
  test("Programmfehler sofort als Störung, Netzfehler nach 24 Stunden, Selbsttest meldet Gerätegrenzen", async ({
    page,
  }) => {
    await page.addInitScript(
      () => (window.VL_SYNC_URL = "http://127.0.0.1:4173"),
    );
    await page.addInitScript(webkitLimit, WEBKIT_ARGS);
    await page.goto("/");
    await ready(page);
    const h = 36e5;
    const find = (cfg, err, kind) =>
      page.evaluate(
        async ([c, e, k]) => {
          await kvPut("sync-config", c);
          SYNC.error = e;
          SYNC.errorKind = k;
          await loadSyncState();
          return syncFinding();
        },
        [cfg, err, kind],
      );
    const now = await page.evaluate(() => Date.now());
    const base = {
      vid: "a".repeat(32),
      token: "b".repeat(64),
      mk: "c",
      kv: 1,
      version: 3,
      recoveryAt: 1,
      since: now - 10 * 864e5,
      devices: { d1: { at: now }, d2: { at: now } },
    };
    // Fall vom iPhone: letzte Synchronisierung vor gut 25 Stunden, Programmfehler → sofort (früher: erst nach 2 Tagen)
    const f = await find(
      { ...base, last: now - 25.6 * h },
      "Maximum call stack size exceeded.",
      "intern",
    );
    expect(f).toMatchObject({
      sev: 2,
      title: "Synchronisierung gestört (Programmfehler)",
    });
    expect(f.detail).toContain("vor 25 Stunden");
    expect(
      await find(
        { ...base, last: now - 0.2 * h },
        "Maximum call stack size exceeded.",
        "intern",
      ),
    ).toMatchObject({ sev: 2 });
    // Netz: kurzer Aussetzer kein Hinweis, ab 24 Stunden schon (früher 2 Tage)
    expect(
      await find({ ...base, last: now - 5 * h }, "Load failed", "netz"),
    ).toBeNull();
    expect(
      (await find({ ...base, last: now - 25 * h }, "Load failed", "netz"))
        .title,
    ).toBe("Synchronisierung funktioniert seit 25 Stunden nicht");
    // Datenumfang: ab 2.18.2 an der echten Grenze (Cloudflare D1, 1.800.000 Zeichen in der App) – 3,5 MB ist längst dringend
    const big = await page.evaluate(async () => {
      SYNC.size = 3.5 * 1048576;
      SYNC.error = null;
      await loadSyncState();
      const f = syncFinding();
      SYNC.size = 0;
      return f;
    });
    expect(big).toMatchObject({ sev: 2 });
    expect(big.title).toBe("Synchronisierte Daten nahe an der Speichergrenze");
    expect(big.detail).toContain("von höchstens 1758 KB");
    // Fehlerart wird im echten Durchlauf richtig erkannt
    const kinds = await page.evaluate(async () => {
      const out = {};
      await kvPut("sync-config", null); // gültige Kopplung statt der künstlichen Werte oben
      await syncCreate();
      const T = (err) => ({
        get: async () => Promise.reject(err),
        put: async () => ({}),
      });
      await syncOnce(T(new RangeError("Maximum call stack size exceeded.")));
      out.intern = SYNC.errorKind;
      await syncOnce(
        T(Object.assign(new TypeError("Load failed"), { net: true })),
      );
      out.netz = SYNC.errorKind;
      await syncOnce(
        T(Object.assign(new Error("Server 503"), { status: 503 })),
      );
      out.server = SYNC.errorKind;
      out.codes = LOG.filter((e) => /^sync\./.test(e.code)).map((e) => e.code);
      out.scan = incidentScan().map((x) => x.key);
      return out;
    });
    expect(kinds).toMatchObject({
      intern: "intern",
      netz: "netz",
      server: "netz",
    });
    expect(kinds.codes).toEqual(
      expect.arrayContaining(["sync.intern", "sync.fail"]),
    );
    expect(kinds.scan).toContain("err:sync.intern"); // geht an die Störungsmeldung (Claude), einmal – nicht doppelt
    expect(kinds.scan.filter((k) => /sync/.test(k)).length).toBe(1);
    // Selbsttest erkennt eine fehlerhafte Kodierung auf dem Gerät (Kodierung wie bis 2.18.0)
    const self = await page.evaluate(() => {
      const keep = b64;
      b64 = (u8) => btoa(String.fromCharCode(...u8));
      try {
        return {
          r: syncSelfTest(),
          log: LOG.some((e) => e.code === "sync.selbsttest"),
        };
      } finally {
        b64 = keep;
      }
    });
    expect(self.r).toContain(
      "FEHLER (RangeError: Maximum call stack size exceeded",
    );
    expect(self.log).toBe(true);
  });
});
