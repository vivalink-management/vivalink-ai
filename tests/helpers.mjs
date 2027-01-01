// Gemeinsame Test-Hilfen. Alle Testdaten sind künstlich.
import { expect } from "@playwright/test";

/* Sammelt JavaScript-Fehler und blockiert (und protokolliert) jede Anfrage an fremde Server. */
const EIGENER_SERVER = "http://127.0.0.1:" + Number(process.env.PW_PORT || 4173) + "/";
export async function guard(page) {
  const errors = [],
    external = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console: " + m.text());
  });
  await page.route(
    (u) => !u.href.startsWith(EIGENER_SERVER), // ab 2.56: Port aus PW_PORT (parallele Arbeitsverzeichnisse) – Prüfung unverändert streng
    (r) => {
      external.push(r.request().url());
      return r.abort();
    },
  );
  return { errors, external };
}
export async function ready(page) {
  await expect(page.locator('nav button[data-id="home"]')).toBeVisible();
  await page.waitForFunction(() => typeof S !== "undefined" && S && Array.isArray(S.tasks));
}
/* Neu laden nach einem Versionswechsel (Service Worker aktiv): In WebKit bleibt das „load“-Ereignis gelegentlich aus bzw.
   der Start dauert, während der neue Service Worker installiert (CI 30.11.2026). Gewartet wird auf den
   App-Start (Navigation und Daten) – bis 30 s, ohne erneutes Laden, damit echte Startfehler weiterhin auffallen. */
export async function reloadReady(page) {
  await swInstallAbwarten(page);
  /* Chromium bricht das Neuladen mit „net::ERR_ABORTED“ ab, wenn ein Service Worker mit sofortiger Übernahme (z. B. 2.11.1:
     skipWaiting + clients.claim) genau währenddessen aktiv wird (CI 01.01.2027). Nur dieser vom Browser abgebrochene
     Ladevorgang wird einmal erneut angestoßen; jeder andere Fehler und jeder Startfehler danach fällt weiterhin auf. */
  try {
    await page.reload({ waitUntil: "commit" });
  } catch (e) {
    if (!/ERR_ABORTED|frame was detached/.test(String(e && e.message))) throw e;
    await swInstallAbwarten(page);
    await page.reload({ waitUntil: "commit" });
  }
  // versionsunabhängig (auch alte Versionen ohne VL_READY): Navigation sichtbar und Daten geladen
  const ok = () => page.evaluate(() => !!document.querySelector('nav button[data-id="home"]') && typeof S !== "undefined" && !!S && Array.isArray(S.tasks)).catch(() => false);
  try {
    await expect.poll(ok, { timeout: 30_000 }).toBe(true);
  } catch (e) {
    // Diagnose für seltene Startfehler (WebKit, CI 03.12.2026, 1 von 26 Läufen): Zustand der Seite und des Service Workers
    // in die Fehlermeldung übernehmen – der Test schlägt weiterhin fehl, es wird nichts wiederholt.
    const d = await page
      .evaluate(async () => {
        const sw = navigator.serviceWorker;
        const reg = sw ? await Promise.race([sw.getRegistration(), new Promise((r) => setTimeout(() => r("zeitüberschreitung"), 2000))]) : null;
        const st = (w) => (w ? w.state + " " + (w.scriptURL || "").split("/").pop() : "-");
        return {
          url: location.href,
          readyState: document.readyState,
          version: typeof APP_VERSION === "undefined" ? "?" : APP_VERSION,
          skripte: [...document.scripts].map((s) => (s.src || "").split("/").pop()).filter(Boolean).length,
          nav: !!document.querySelector("nav"),
          S: typeof S === "undefined" ? "undefiniert" : S ? "vorhanden" : String(S),
          controller: sw && sw.controller ? st(sw.controller) : "-",
          reg: reg && typeof reg === "object" ? { aktiv: st(reg.active), wartend: st(reg.waiting), installierend: st(reg.installing) } : String(reg),
          koerper: (document.body ? document.body.innerText : "").slice(0, 200),
        };
      })
      .catch((x) => "Seite nicht auswertbar: " + (x && x.message));
    e.message += "\nDiagnose: " + JSON.stringify(d);
    throw e;
  }
  await ready(page);
}
/* ab 2.59: Nie neu laden, während ein Service Worker installiert. Ursache der wiederkehrenden WebKit-Fehler „Service Worker
   nach 30 s nicht bereit … installierend“ (CI 16.12. Lauf #586, 27.12. Lauf #666): Wurde die einzige Seite mitten in der
   ERSTEN Installation neu geladen, blieb WebKit unter Last dauerhaft in „installing“ stehen. e4bf3e8 behob das nur in einem
   Test; das gleiche Muster (goto → Daten setzen → reloadReady) steckte in weiteren Tests. Jetzt gilt es für alle Tests.
   Hängt die Installation schon OHNE Neuladen, ist das ein echter Fehler: Der Test schlägt mit eigener Meldung fehl.
   Ohne Service Worker (serviceWorkers „block“, alte Versionen ohne sw.js) wird nicht gewartet. */
export async function swInstallAbwarten(page, ms = 30_000) {
  const r = await page
    .evaluate(async (ms) => {
      const sw = navigator.serviceWorker;
      if (!sw) return "kein";
      const reg = await Promise.race([sw.getRegistration(), new Promise((r) => setTimeout(() => r(null), 2000))]);
      const w = reg && reg.installing;
      if (!w) return "kein";
      return new Promise((ok) => {
        const fertig = () => w.state !== "installing" && ok(w.state);
        w.addEventListener("statechange", fertig);
        fertig();
        setTimeout(() => ok("haengt"), ms);
      });
    }, ms)
    .catch(() => "nicht auswertbar"); // Seite navigiert gerade: dann gibt es nichts abzuwarten
  if (r === "haengt") throw new Error("Service Worker hängt " + ms / 1000 + " s in „installing“, OHNE dass neu geladen wurde – echter Installationsfehler, kein Testablauf-Problem");
  return r;
}
/* Warten, bis ein Service Worker aktiv ist – höchstens 30 s statt unbegrenzt. Kommt keiner (WebKit, CI 04.12.2026: Test
   hing bis zur Testgrenze), schlägt der Test mit dem Zustand der Registrierung und den Protokolleinträgen der App zum
   Service Worker fehl; es wird nichts wiederholt oder übersprungen. */
export async function swReady(page, ms = 30_000) {
  const ok = await page.evaluate((ms) => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]), ms);
  if (ok) return;
  const d = await page
    .evaluate(async () => {
      const sw = navigator.serviceWorker;
      const reg = await Promise.race([sw.getRegistration(), new Promise((r) => setTimeout(() => r("zeitüberschreitung"), 2000))]);
      const st = (w) => (w ? w.state : "-");
      const log = typeof LOG !== "undefined" && Array.isArray(LOG) ? LOG.filter((e) => /sw/i.test(e.code || "")).slice(-5) : "kein Protokoll";
      return { version: typeof APP_VERSION === "undefined" ? "?" : APP_VERSION, controller: sw.controller ? sw.controller.state : "-", reg: reg && typeof reg === "object" ? { aktiv: st(reg.active), wartend: st(reg.waiting), installierend: st(reg.installing) } : String(reg), log };
    })
    .catch((x) => "Seite nicht auswertbar: " + (x && x.message));
  throw new Error("Service Worker nach " + ms / 1000 + " s nicht bereit. Diagnose: " + JSON.stringify(d));
}
export async function open(page) {
  await page.goto("/");
  await ready(page);
}
/* ab 2.44: untere Leiste = Start, Aufgaben, Insta, KI-Chat, Mehr. Das Gedächtnis liegt unter „Mehr › Gedächtnis“. */
export const nav = async (page, id) => {
  if (id !== "memory") return page.click(`nav button[data-id="${id}"]`);
  // ältere Versionen (vor 2.44, z. B. in Update-/Rückbau-Tests) hatten einen eigenen Knopf „Gedächtnis“
  const alt = page.locator('nav button[data-id="memory"]');
  if (await alt.count()) return alt.click();
  await page.click('nav button[data-id="more"]');
  await page.click('#app .lrow[data-a="tab"][data-id="memory"]');
};
/* Tab „KI-Chat“ → Bereich „Aufträge an ChatGPT/Claude“ (seit 2.11 hinter der Umschaltung Chat | Aufträge) */
export async function openAuftraege(page) {
  await nav(page, "ai");
  await page.click('.seg button[data-a="kiTab"][data-id="auftraege"]');
}
/* Legt Daten direkt im Gerätespeicher ab und lädt die App neu (simuliert vorhandene Nutzerdaten). */
export async function seed(page, kv) {
  await open(page);
  await page.evaluate(async (kv) => {
    for (const k in kv) await kvPut(k, kv[k]);
  }, kv);
  await page.reload();
  await ready(page);
}
export const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(S)));
export const kv = (page, k) => page.evaluate((k) => kvGet(k), k);
/* Ersetzt die Zwischenablage (funktioniert in allen Browsern gleich). fail=true simuliert eine Sperre. */
export async function stubClipboard(page, fail = false) {
  await page.addInitScript((fail) => {
    const c = {
      writeText: async (t) => {
        if (fail) throw Object.assign(new Error("blocked"), { name: "NotAllowedError" });
        window.__clip = t;
      },
    };
    Object.defineProperty(navigator, "clipboard", { value: c, configurable: true });
  }, fail);
}
export const clip = (page) => page.evaluate(() => window.__clip);
/* Wartet, bis die Meldung den erwarteten Text zeigt (Aktionen laufen asynchron). */
export async function expectToast(page, text) {
  await expect(page.locator("#toast")).toContainText(text);
}
export async function toastText(page) {
  const t = page.locator("#toast");
  await expect(t).toBeVisible();
  return t.textContent();
}
export async function waitClip(page) {
  await expect.poll(() => clip(page)).toBeTruthy();
  return clip(page);
}
/* Freier Port für eigene Test-Server (statt fester Nummern je Arbeitsprozess – vermeidet Überschneidungen) */
// Freie Ports für eigene Testserver. Früher: Port 0 vom Betriebssystem, sofort wieder freigegeben – parallel laufende
// Testprozesse konnten dann denselben Port erhalten (Lauf #508, 11.12.2026: der Server für Version 2.18.1 startete nicht,
// weil ein anderer Test den Port schon belegte, und der Test sprach mit einem 2.41.0-Server). Jetzt: jeder parallele
// Testprozess bekommt einen eigenen festen Bereich unterhalb der vom Betriebssystem zufällig vergebenen Ports
// (Linux ab 32768), innerhalb des Bereichs fortlaufend und nur, wenn der Port wirklich frei ist.
// Belegt sind sonst nur feste Ports: 4173–4500, 8787, 9231 und 25400+ (PostgreSQL der Verwaltungs-Tests).
export const PORT_BASIS = 26000,
  PORT_BEREICH = 250,
  PORT_PROZESSE = 24;
let portZaehler = 0;
export function portBereich(index = Number(process.env.TEST_PARALLEL_INDEX || 0)) {
  const i = Number.isInteger(index) && index >= 0 ? index % PORT_PROZESSE : 0;
  return [PORT_BASIS + i * PORT_BEREICH, PORT_BASIS + (i + 1) * PORT_BEREICH - 1];
}
export async function freePort() {
  const { createServer } = await import("node:net");
  const [von] = portBereich();
  const frei = (port) =>
    new Promise((ok) => {
      const s = createServer();
      s.once("error", () => ok(false));
      s.listen(port, "127.0.0.1", () => s.close(() => ok(true)));
    });
  for (let n = 0; n < PORT_BEREICH; n++) {
    const port = von + (portZaehler++ % PORT_BEREICH);
    if (await frei(port)) return port;
  }
  throw new Error("kein freier Testport im Bereich ab " + von);
}

// Update-Tests: keine echten Server. Fremde Adressen werden blockiert. Die Synchronisierungsadresse der App zeigt im Test auf
// denselben Ursprung (/__sync-ausfall, von tests/server.mjs wie ein vorübergehend ausgefallener Server mit 503 beantwortet;
// die Inhaltsrichtlinie der App erlaubt „self“). So läuft ein automatischer Synchronisierungsversuch der gekoppelten App wie
// im echten Betrieb bei einer Störung ab.
// Ursache (CI 15.12.2026): Vorher beantwortete der Test Anfragen an die echte Adresse selbst. WebKit schickt die CORS-
// Vorabanfrage (OPTIONS) aber an Playwright vorbei ins echte Netz; der echte Server lehnt den Testursprung ab („access
// control checks“, „Load failed“). Die Anfrage enthielt keine Daten und keinen Schlüssel, verließ aber den Rechner.
export const SYNC_ECHT = "https://vivalink-sync.hidden-art-0326.workers.dev";
export async function abgeschottet(ctx, port) {
  await ctx.addInitScript(() => {
    // config.js setzt die Adresse später; im Test bleibt sie auf dem eigenen Ursprung
    Object.defineProperty(window, "VL_SYNC_URL", { configurable: false, get: () => location.origin + "/__sync-ausfall", set: () => {} });
  });
  await ctx.route((u) => !u.href.startsWith(`http://127.0.0.1:${port}/`), (r) => r.abort());
}
/* „Mehr“ (seit 2.35): selten benötigte Bereiche sind eingeklappt (Daten übertragen, Sicherheitskopie, Datenschutz).
   Öffnet die Gruppe wie der Nutzer per Tipp auf die Überschrift; ohne Wirkung, wenn sie schon offen ist oder es sie
   (in älteren Versionen bei Update-Tests) nicht gibt. */
export async function mehrGruppe(page, id) {
  const d = page.locator(`details#mg-${id}`);
  if (!(await d.count())) return;
  if (!(await d.evaluate((e) => e.open))) await d.locator(":scope > summary").click();
  await expect(d).toHaveAttribute("open", "");
}

/* Hintergrund-Agent: die Ansicht zeigt zuerst den bekannten Stand und zeichnet nach dem Abruf neu (ab 2.36).
   Wartet, bis der aktuelle Stand gezeichnet ist (kein „wird aktualisiert …“ mehr). */
export async function agentAktuell(page) {
  await expect(page.locator("#agStand")).toBeVisible();
  await expect(page.locator("#agStand")).not.toContainText("wird aktualisiert");
}
