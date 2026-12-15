// Gemeinsame Test-Hilfen. Alle Testdaten sind künstlich.
import { expect } from "@playwright/test";

/* Sammelt JavaScript-Fehler und blockiert (und protokolliert) jede Anfrage an fremde Server. */
export async function guard(page) {
  const errors = [],
    external = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console: " + m.text());
  });
  await page.route(
    (u) => !u.href.startsWith("http://127.0.0.1:4173/"),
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
  await page.reload({ waitUntil: "commit" });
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

// Update-Tests: keine echten Server. Fremde Adressen werden blockiert. Anfragen an die Synchronisierungsadresse der App
// beantwortet der Test selbst wie ein vorübergehend ausgefallener Server (503, mit CORS-Kopfzeilen) – sie verlassen den
// Rechner nie. So läuft ein automatischer Synchronisierungsversuch der gekoppelten App wie im echten Betrieb bei einer
// Störung ab, statt dass WebKit eine blockierte Anfrage als Seitenfehler („access control checks“) meldet.
// (Eine erfundene Adresse geht nicht: die Inhaltsrichtlinie der App lässt nur ihre eigenen Server zu.)
export const SYNC_ECHT = "https://vivalink-sync.hidden-art-0326.workers.dev";
export async function abgeschottet(ctx, port) {
  await ctx.route((u) => !u.href.startsWith(`http://127.0.0.1:${port}/`), (r) => r.abort());
  // „authorization“ ausdrücklich nennen: „*“ deckt diese Kopfzeile laut Fetch-Standard nicht ab. WebKit setzt das durch und
  // lehnte deshalb die eigene Ersatzantwort ab, sobald die alte App ihren Synchronisierungsversuch tatsächlich startete
  // (nur in Läufen über 4 s; CI 15.12.2026, update-2180, webkit-iphone).
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET,PUT,POST,DELETE,OPTIONS", "access-control-max-age": "0" };
  await ctx.route(SYNC_ECHT + "/**", (r) =>
    r.request().method() === "OPTIONS" ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ status: 503, headers: { ...cors, "content-type": "application/json" }, body: '{"error":"vorübergehend nicht erreichbar"}' }),
  );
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
