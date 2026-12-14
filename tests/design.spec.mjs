// Neues Erscheinungsbild (2.35): helles Design als Standard, Dunkelmodus wählbar, Tagesfortschritt und Kacheln aus
// echten Daten, Navigation mit Symbolen, kompakte „Mehr“-Seite, ausreichender Kontrast. Alle Testdaten sind künstlich.
import { test, expect } from "@playwright/test";
import { guard, seed, open, nav, ready, state, mehrGruppe } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

let g;
test.beforeEach(async ({ page }) => (g = await guard(page)));
test.afterEach(async () => expect(g.errors).toEqual([]));

const NOW = new Date("2026-03-02T09:00:00");
const T = "2026-03-02";
function tasksState() {
  const s = v2State();
  const at = NOW.getTime() - 3600e3;
  s.tasks = [
    { id: "d1", title: "Heute erledigt", prio: "mittel", area: "App", due: T, done: true, doneAt: at, updatedAt: at },
    { id: "d2", title: "Heute fällig A", prio: "hoch", area: "App", due: T, done: false, updatedAt: at },
    { id: "d3", title: "Heute fällig B", prio: "mittel", area: "App", due: T, done: false, updatedAt: at },
    { id: "d4", title: "Überfällig", prio: "hoch", area: "App", due: "2026-02-20", done: false, updatedAt: at },
    { id: "d5", title: "Ohne Frist", prio: "niedrig", area: "App", due: "", done: false, updatedAt: at },
    { id: "d6", title: "Früher erledigt", prio: "niedrig", area: "App", due: "2026-02-01", done: true, doneAt: at - 10 * 864e5, updatedAt: at },
    { id: "d7", title: "Gelöscht", prio: "niedrig", area: "App", due: T, done: true, deleted: true, doneAt: at, updatedAt: at },
  ];
  return s;
}

test("Standard ist hell – auch wenn das Gerät auf dunkel steht; dunkel und „wie das Gerät“ wählbar und gespeichert", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page);
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("light");
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await bg()).toBe("rgb(242, 247, 246)");
  await nav(page, "more");
  await expect(page.locator('button[data-a="theme"][data-id="hell"]')).toHaveClass(/on/);
  await page.click('button[data-a="theme"][data-id="dunkel"]');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
  expect(await bg()).toBe("rgb(13, 21, 23)");
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
  await nav(page, "more");
  await page.click('button[data-a="theme"][data-id="system"]');
  expect(await page.evaluate(() => document.documentElement.hasAttribute("data-theme"))).toBe(false);
  expect(await bg()).toBe("rgb(13, 21, 23)"); // Gerät steht auf dunkel
  await page.emulateMedia({ colorScheme: "light" });
  expect(await bg()).toBe("rgb(242, 247, 246)");
  // Erscheinungsbild ist eine Geräteeinstellung: nicht im synchronisierten Zustand
  expect(JSON.stringify(await state(page))).not.toContain("vl-theme");
});

test("Tagesfortschritt und „Auf einen Blick“ zeigen echte Daten; Finanzen und Agent nur unter „Mehr“ (gelöschte Aufgaben zählen nicht)", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await seed(page, { state: tasksState() });
  // heute erledigt: 1; heute fällig oder überfällig offen: 3 → 1 von 4 = 25 %
  await expect(page.locator("#dayProg")).toContainText("25 %");
  await expect(page.locator("#dayProg")).toContainText("1 von 4 heute fälligen Aufgaben erledigt");
  // ab 2.37: „überfällig“ oben nur einmal – in der Kachel, nicht zusätzlich im Tagesfortschritt
  await expect(page.locator("#dayProg")).not.toContainText("überfällig");
  // ab 2.36: keine Navigationskacheln mehr; Zahlen kompakt unter „Auf einen Blick“. Ab 2.44 kein Abschnitt „Systeme“ (Auftrag des Gründers)
  await expect(page.locator(".stats6 .stat", { hasText: "offen" }).first().locator("b")).toHaveText("4");
  await expect(page.locator(".stats6 .stat", { hasText: "überfällig" }).locator("b")).toHaveText("1");
  await expect(page.locator(".stats6 .stat", { hasText: "Wissen" }).locator("b")).toHaveText(/^\d+$/);
  await expect(page.locator("#systeme")).toHaveCount(0);
  await expect(page.locator("#app h2", { hasText: "Systeme" })).toHaveCount(0);
  await expect(page.locator('#app .lrow[data-a="fin"], #app .lrow[data-a="agent"], #app .lrow[data-a="sync"]')).toHaveCount(0);
  await nav(page, "more");
  await expect(page.locator('#app .lrow[data-a="fin"]')).toContainText("Finanzen");
  await expect(page.locator('#app .lrow[data-a="agent"]')).toContainText("Hintergrund-Agent");
  await nav(page, "home");
  // Aufgaben: Tagesziel-Balken mit demselben Wert
  await nav(page, "tasks");
  await expect(page.locator("#taskGoal")).toContainText("1 von 4 erledigt");
  await expect(page.locator('#taskGoal [role="progressbar"]')).toHaveAttribute("aria-valuenow", "25");
  // Aufgabe erledigen → Fortschritt steigt sofort
  await page.click('button[data-a="toggle"][data-id="d2"]');
  await expect(page.locator("#taskGoal")).toContainText("2 von 4 erledigt");
  await nav(page, "home");
  await expect(page.locator("#dayProg")).toContainText("50 %");
});

test("Ohne fällige Aufgaben: kein erfundener Fortschritt", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const s = v2State();
  s.tasks = [];
  await seed(page, { state: s });
  await expect(page.locator("#dayProg .ring span")).toHaveText("–");
  await expect(page.locator("#dayProg")).toContainText("Keine offenen Aufgaben");
  await nav(page, "tasks");
  await expect(page.locator("#taskGoal")).toHaveCount(0);
});

test("Keine doppelte Navigation: Startseite ohne Bereichskacheln/KI-Chat-Karte; Kennzahlen führen in die richtigen Bereiche; Finanzen, Agent, Synchronisierung nur unter „Mehr“", async ({ page }) => {
  await open(page);
  // ab 2.36: keine Bereichskacheln; ab 2.44: Gedächtnis unter „Mehr“, Finanzen/Agent/Synchronisierung nur unter „Mehr“ (kein „Systeme“ auf Start)
  await expect(page.locator("#app .tile")).toHaveCount(0);
  await expect(page.locator('#app .wide[data-id="ai"]')).toHaveCount(0);
  await expect(page.locator('#app [data-a="tab"][data-id="memory"].tile, #app [data-a="tab"][data-id="ai"]')).toHaveCount(0);
  await page.locator(".stats6 .stat", { hasText: "offen" }).first().click();
  await expect(page.locator("#app h1")).toHaveText("Aufgaben");
  await expect(page.locator('nav button[data-id="tasks"]')).toHaveAttribute("aria-current", "page");
  await nav(page, "home");
  await page.locator(".stats6 .stat", { hasText: "Wissen" }).click();
  await expect(page.locator("#app h1")).toHaveText("Gedächtnis");
  await nav(page, "home");
  await expect(page.locator("#systeme")).toHaveCount(0);
  await nav(page, "more");
  await page.click('#app .lrow[data-a="fin"]');
  await expect(page.locator("#sheet")).toBeVisible();
  await expect(page.locator("#sheet")).toContainText("Finanzen");
  await page.click('#sheet button[data-a="close"]');
  // Finanzen, Hintergrund-Agent und Synchronisierung: je genau ein Eintrag, nur unter „Mehr“
  await nav(page, "more");
  await expect(page.locator('#app .lrow[data-a="fin"]')).toHaveCount(1);
  await expect(page.locator('#app .lrow[data-a="agent"]')).toHaveCount(1);
  await expect(page.locator('#app .lrow[data-a="sync"]')).toHaveCount(1);
  await expect(page.locator('#app .lrow[data-a="tab"][data-id="memory"]')).toHaveCount(1);
  await nav(page, "ai");
  await expect(page.locator('nav button[data-id="ai"]')).toHaveClass(/on/);
  // jede Schaltfläche der Navigation: Symbol und Beschriftung – ab 2.44 genau fünf: Start, Aufgaben, Insta, KI-Chat, Mehr
  await expect(page.locator("nav button")).toHaveCount(5);
  expect(await page.locator("nav button").evaluateAll((b) => b.map((x) => x.textContent.trim()))).toEqual(["Start", "Aufgaben", "Insta", "KI-Chat", "Mehr"]);
  for (const [id, l] of [["home", "Start"], ["tasks", "Aufgaben"], ["studio", "Insta"], ["ai", "KI-Chat"], ["more", "Mehr"]]) {
    const b = page.locator(`nav button[data-id="${id}"]`);
    await expect(b.locator("svg.ic")).toHaveCount(1);
    await expect(b).toHaveText(l);
  }
});

test("Mehr: kompakt – Werkzeuge direkt erreichbar, Seltenes eingeklappt, Zustand bleibt beim Neuaufbau erhalten", async ({ page }) => {
  await open(page);
  await nav(page, "more");
  for (const a of ["fin", "dat", "lage", "wp", "dec", "kpi", "mail", "agent", "sync", "auto", "snaps", "diag", "aiTest"]) await expect(page.locator(`#app button[data-a="${a}"]`)).toBeVisible();
  for (const id of ["daten", "kopie", "schutz"]) expect(await page.locator(`details#mg-${id}`).evaluate((e) => e.open)).toBe(false);
  await expect(page.locator("#imp")).toBeHidden();
  await mehrGruppe(page, "daten");
  await expect(page.locator("#imp")).toBeVisible();
  await page.evaluate(() => render()); // z. B. nach Synchronisierung
  await expect(page.locator("#imp")).toBeVisible();
  await page.locator("details#mg-daten summary").click();
  await expect(page.locator("#imp")).toBeHidden();
  await page.evaluate(() => render());
  await expect(page.locator("#imp")).toBeHidden();
});

/* Kontrast (WCAG 2.1): normaler Text mindestens 4,5:1 gegenüber dem tatsächlich darunterliegenden Hintergrund */
async function contrastIssues(page) {
  return page.evaluate(() => {
    const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
    const lum = ([r, g, b]) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const bgOf = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.backgroundImage && cs.backgroundImage !== "none" && e !== document.body) return null; // Verlaufsflächen getrennt geprüft
        const c = rgb(cs.backgroundColor);
        if (c.length >= 3 && (c.length < 4 || c[3] > 0.9)) return c.slice(0, 3);
      }
      return rgb(getComputedStyle(document.body).backgroundColor).slice(0, 3);
    };
    const out = [];
    for (const el of document.querySelectorAll("#app *, nav *")) {
      if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || el.closest("[hidden],details:not([open]) > :not(summary)") || el.closest(".testbar")) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || Number(cs.opacity) < 1 || el.closest(".old,.done,[style*='opacity']")) continue;
      const bg = bgOf(el);
      if (!bg) continue;
      const a = lum(rgb(cs.color).slice(0, 3)),
        b = lum(bg);
      const k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
      if (k < (big ? 3 : 4.5)) out.push(k.toFixed(2) + ": „" + el.textContent.trim().slice(0, 30) + "“ (" + el.tagName.toLowerCase() + "." + el.className + ")");
    }
    return [...new Set(out)];
  });
}

for (const theme of ["hell", "dunkel"]) {
  test(`Kontrast der Hauptansichten (${theme})`, async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await page.addInitScript((t) => localStorage.setItem("vl-theme", t), theme);
    await seed(page, { state: tasksState() });
    const found = {};
    for (const t of ["home", "tasks", "memory", "studio", "ai", "more"]) {
      await nav(page, t);
      await page.waitForTimeout(100);
      const i = await contrastIssues(page);
      if (i.length) found[t] = i;
    }
    expect(found).toEqual({});
  });
}
