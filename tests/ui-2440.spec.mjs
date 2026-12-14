// Version 2.44.0 (Auftrag des Gründers 14.12.2026): untere Leiste genau Start – Aufgaben – Insta – KI-Chat – Mehr,
// Gedächtnis unter „Mehr“ (alle Funktionen und internen Verweise bleiben), „Studio“ heißt sichtbar „Insta“,
// kein Abschnitt „Systeme“ auf der Startseite (Agent, Synchronisierung, Finanzen nur unter „Mehr“),
// Produktiv-Symbol aus dem Original-Logo, Symbol der Testversion unverändert. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { guard, open, nav, seed, state } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

test("Navigation: genau fünf Bereiche, gleichmäßig verteilt; Gedächtnis unter „Mehr“ mit Rückweg; interne Verweise funktionieren", async ({ page }) => {
  const g = await guard(page);
  const s = v2State();
  await seed(page, { state: s });
  const n = await page.evaluate(() => [...document.querySelectorAll("nav button")].map((b) => ({ t: b.textContent.trim(), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, x: b.getBoundingClientRect().x })));
  expect(n.map((x) => x.t)).toEqual(["Start", "Aufgaben", "Insta", "KI-Chat", "Mehr"]);
  const ws = n.map((x) => x.w);
  expect(Math.max(...ws) - Math.min(...ws)).toBeLessThanOrEqual(1); // gleich breit
  for (let i = 1; i < n.length; i++) expect(Math.abs(n[i].x - n[i - 1].x - ws[0])).toBeLessThanOrEqual(1); // ohne Lücken
  expect(Math.min(...n.map((x) => x.h))).toBeGreaterThanOrEqual(44);
  await expect(page.locator('nav button[data-id="memory"]')).toHaveCount(0);
  // Gedächtnis über „Mehr“: Einträge vollständig da, „Mehr“ bleibt markiert, Rückweg
  const anzahl = (await state(page)).memory.filter((m) => m.active).length;
  await nav(page, "more");
  await expect(page.locator('#app .lrow[data-a="tab"][data-id="memory"]')).toContainText(anzahl + " aktive");
  await page.click('#app .lrow[data-a="tab"][data-id="memory"]');
  await expect(page.locator("#app h1")).toHaveText("Gedächtnis");
  await expect(page.locator('nav button[data-id="more"]')).toHaveAttribute("aria-current", "page");
  expect(await page.locator("#list .card[data-mid]").count()).toBeGreaterThan(0);
  await expect(page.locator('#app button[data-a="newMem"]')).toBeVisible();
  await page.click('#app button.back[data-id="more"]');
  await expect(page.locator("#app h1")).toHaveText("Mehr");
  // interner Verweis von der Startseite („Wissen“) führt weiterhin ins Gedächtnis
  await nav(page, "home");
  await page.locator(".stats6 .stat", { hasText: "Wissen" }).click();
  await expect(page.locator("#app h1")).toHaveText("Gedächtnis");
  // Insta: sichtbarer Name, Instagram-Symbol und Funktionen unverändert
  await nav(page, "studio");
  await expect(page.locator("#app h1")).toHaveText("Insta");
  await expect(page.locator('nav button[data-id="studio"] svg.ic')).toHaveCount(1);
  await expect(page.locator('#app button[data-a="stBrand"]').first()).toBeVisible();
  expect(await page.locator("#app").textContent()).not.toMatch(/Studio/);
  expect(g.errors).toEqual([]);
});

test("Startseite: kein „Systeme“; Agent, Synchronisierung und Finanzen genau einmal – unter „Mehr“; Warnung nur bei Bedarf", async ({ page, context }) => {
  await context.addInitScript(() => (window.VL_AGENT_URL = "http://127.0.0.1:4173"));
  const g = await guard(page);
  await open(page);
  const zaehle = () => page.evaluate(() => ["agent", "sync", "fin"].map((a) => document.querySelectorAll(`#app .lrow[data-a="${a}"]`).length));
  await expect(page.locator("#app h2", { hasText: "Systeme" })).toHaveCount(0);
  expect(await zaehle()).toEqual([0, 0, 0]);
  await nav(page, "more");
  expect(await zaehle()).toEqual([1, 1, 1]);
  // Not-Aus des Agenten → Warnung mit Verweis auf der Startseite (kontextbezogen, kein zweites Menü)
  await page.evaluate(() => {
    AGENT.status = { einstellungen: { notaus: true }, letzterLauf: Date.now() };
    tab = "home";
    render();
  });
  await expect(page.locator("#sysWarn")).toContainText("Not-Aus");
  // Verweis öffnet dasselbe Agent-Fenster wie „Mehr › Hintergrund-Agent“ (hier ohne Verbindung: Kurzfassung)
  await page.evaluate(() => (window.VL_AGENT_URL = ""));
  await page.click('#sysWarn .lrow[data-a="agent"]');
  await expect(page.locator("#sheet h1")).toHaveText("Hintergrund-Agent");
  expect(g.errors.filter((e) => !/Failed to load resource|ERR_|net::/.test(e))).toEqual([]);
});

/* Bildmarke im Canvas vermessen: Umriss (nicht weiße Pixel), Mitte, Breite im Verhältnis, Farben */
async function vermessen(page, url) {
  return page.evaluate(async (u) => {
    const im = new Image();
    im.src = u;
    await im.decode();
    const c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const x = c.getContext("2d");
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, pink = 0, lila = 0, orange = 0, gruen = 0;
    for (let y = 0; y < c.height; y++)
      for (let i = 0; i < c.width; i++) {
        const k = (y * c.width + i) * 4, r = d[k], g = d[k + 1], b = d[k + 2];
        if (Math.min(r, g, b) >= 235) continue;
        x0 = Math.min(x0, i), x1 = Math.max(x1, i), y0 = Math.min(y0, y), y1 = Math.max(y1, y);
        if (r > 200 && g < 80 && b > 60 && b < 160) pink++;
        if (b > 150 && r > 60 && r < 160 && g < 60) lila++;
        if (r > 220 && g > 90 && g < 160 && b < 60) orange++;
        if (g > r + 30 && g > b) gruen++;
      }
    const ecke = [0, (c.width - 1) * 4].map((k) => [d[k], d[k + 1], d[k + 2]]);
    return { w: c.width, breite: (x1 - x0 + 1) / c.width, hoehe: (y1 - y0 + 1) / c.height, mx: (x0 + x1) / 2 / c.width, my: (y0 + y1) / 2 / c.height, pink, lila, orange, gruen, ecke };
  }, url);
}

test("Produktiv-Symbol = Original-Logo (Farben, Proportionen, mittig, weißer Rand); Testversion behält ihr eigenes Symbol", async ({ page }) => {
  await open(page);
  const orig = await vermessen(page, "/brand/vivalink-logo-original.png");
  for (const f of ["icon-180.png", "icon-167.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png"]) {
    const m = await vermessen(page, "/" + f);
    expect(m.ecke, f).toEqual([[255, 255, 255], [255, 255, 255]]); // weißer Hintergrund
    expect(Math.abs(m.breite - orig.breite), f).toBeLessThan(0.02); // gleiche Größe im Verhältnis zur Fläche
    expect(Math.abs(m.breite / m.hoehe - orig.breite / orig.hoehe), f).toBeLessThan(0.12); // gleiche Proportionen
    expect(Math.abs(m.mx - 0.5), f).toBeLessThan(0.02); // mittig
    expect(Math.abs(m.my - 0.5), f).toBeLessThan(0.02);
    expect(m.breite, f).toBeLessThan(0.8); // Rand (auch für die runde Maske)
    expect(m.pink > 0 && m.lila > 0 && m.orange > 0, f + JSON.stringify(m)).toBe(true); // Originalfarben
    expect(m.gruen, f).toBe(0);
  }
  // Manifest, Apple-Symbole und Favicon verweisen auf diese Dateien; Offline-Liste enthält sie
  const man = await (await page.request.get("/manifest.webmanifest")).json();
  expect(man.icons.map((i) => i.src + ":" + (i.purpose || ""))).toEqual(["icon-180.png:", "icon-192.png:any", "icon-512.png:any", "icon-maskable-512.png:maskable"]);
  const sw = await (await page.request.get("/sw.js")).text();
  for (const f of ["icon-180.png", "icon-167.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "favicon.png"]) expect(sw).toContain('"' + f + '"');
  // Testversion: Symbole Byte für Byte unverändert (grünes V mit TEST-Kennzeichen)
  const H = { "icon-167.png": "8b5e4e55adcde9d42bdc755b72c46f2eb56cc3468ecd304d5de23eae2ec8fc01", "icon-180.png": "39f2ce35cabd0d6d47199797c5e03f96452e83e2c35d8fa0800158454c67526f", "icon-192.png": "3703e066177aac93a9acbfc47725687f2f93571737fc282588eb49b51fcd9e48", "icon-512.png": "e2f9f51dcbbb15e2fe21d338cd34dd0baf20d8550904ba94e2e35c5e9c5f0e18", "icon-maskable-512.png": "eedc391f80d5f2f3c9402c7c7f190f2501d00e01a076038426d29ece7020e849", "favicon.png": "20816b415fc611f92668dac8fe49f9c749afd3c323b9dc6a280521f5981743dd" };
  for (const [f, h] of Object.entries(H)) expect(createHash("sha256").update(readFileSync("test-build/" + f)).digest("hex"), f).toBe(h);
  const t = await vermessen(page, "data:image/png;base64," + readFileSync("test-build/icon-512.png").toString("base64"));
  expect(t.gruen).toBeGreaterThan(100);
  // build-test.mjs übernimmt die eigenen Symbole der Testversion
  expect(readFileSync("scripts/build-test.mjs", "utf8")).toMatch(/cpSync\("test-build\/" \+ f/);
});

test("Unschärfe-Diagnose: Probe G verschiebt den Inhalt nur vorübergehend tiefer (nichts gespeichert), „Vergleich beenden“ stellt alles her", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const y0 = await page.locator("#app .hdr h1").evaluate((e) => e.getBoundingClientRect().top);
  const ls0 = await page.evaluate(() => JSON.stringify(localStorage));
  await page.evaluate(() => dsVergleich(document));
  await expect(page.locator("#dsVergleich")).toContainText("Abstand zum oberen Rand");
  await page.click('[data-a="dsTiefer"]');
  const y1 = await page.locator("#app .hdr h1").evaluate((e) => e.getBoundingClientRect().top);
  expect(Math.round(y1 - y0)).toBe(48);
  await expect(page.locator('[data-a="dsTiefer"]')).toHaveText("Probe G beenden");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(ls0); // nichts gespeichert
  await page.click('[data-a="dsEnde"]');
  const y2 = await page.locator("#app .hdr h1").evaluate((e) => e.getBoundingClientRect().top);
  expect(y2).toBe(y0);
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.classList.contains("ds-tiefer"))).toBe(false);
  expect(g.errors).toEqual([]);
});
