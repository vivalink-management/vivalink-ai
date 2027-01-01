// Autonomie: Zyklus, Freigaben nur durch den Gründer (keine automatischen Berechtigungen, ab 2.24), Stufe 3 nie,
// Aufgaben-Kanal für geplante KI-Aufgaben (nur öffentliche Fakten, Ergebnisse nur als Entwürfe). Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, seed, nav, state, kv, expectToast } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";
import { holen, abgeben, pruefen } from "../scripts/ki-aufgabe.mjs";

const BASE = "http://127.0.0.1:4173";
const NOW = new Date("2026-03-02T09:00:00");
function brandOk(s) {
  s.studio = { brand: { region: "Testregion", signup: "Registrierung über vivalink.me", colorsConfirmed: true, website: "vivalink.me" }, settings: {}, posts: [], learned: {} };
  return s;
}
test.beforeEach(async ({ page }) => page.clock.setFixedTime(NOW));

test("Freigaben nur durch den Gründer: Zyklus gibt nie automatisch frei – auch nicht mit einer älteren Berechtigung; alte Berechtigung sichtbar und widerrufbar", async ({ page }) => {
  // Entscheidung des Gründers (03.12.2026): „Beiträge automatisch freigeben“ ist abgeschaltet (ab 2.24.0)
  const g = await guard(page);
  const s0 = brandOk(v2State());
  // Berechtigung aus einer älteren Version (2.23 und früher), noch gültig
  s0.grants = [{ id: "gAltApprove", action: "post.approve", until: "2026-12-31", max: 5, per: "woche", note: "", createdAt: 1, revokedAt: null, updatedAt: 1 }];
  await seed(page, { state: s0 });
  await page.evaluate(() => {
    const mk = (date, title, caption) => S.studio.posts.push(makePost({ date, pillar: "community", type: "einzelbild", title, hook: title, slides: [{ template: "frage", title }], caption }, "ki"));
    mk("2026-03-03", "Eins", "Text eins vivalink.me");
    mk("2026-03-04", "Zwei", "Text zwei vivalink.me");
    return save();
  });
  const rep = await page.evaluate(() => runCycle("test"));
  expect(rep.steps.map((s) => s.k)).toEqual(["erfassen", "analysieren", "aufgaben", "massnahmen", "entwuerfe", "freigaben", "ausfuehren", "pruefen", "lauf"]);
  expect(rep.steps.find((s) => s.k === "freigaben")).toMatchObject({ n: 0, note: "2 warten auf deine Freigabe" });
  expect((await state(page)).studio.posts.filter((p) => p.status === "freigegeben")).toHaveLength(0);
  const r = await page.evaluate(() => ({
    auto: mayRun("post.approve", "auto"),
    chat: mayRun("post.approve", "chat").ok,
    gruender: mayRun("post.approve", "gruender").ok,
    grantable: Object.keys(GRANTABLE),
    frozen: Object.isFrozen(GRANTABLE),
    add: addGrant("post.approve", addDays(today(), 10), 1),
    pending: pendingGrants().length,
    autoLog: ACTIONS.filter((a) => a.name === "post.approve" && a.by !== "gruender" && a.ok).length,
  }));
  expect(r.auto).toMatchObject({ ok: false, why: expect.stringContaining("nur durch dich") });
  expect([r.chat, r.gruender]).toEqual([false, true]); // bewusst durch dich: weiterhin möglich
  // ab 2.44 nur interne Kategorie-Freigaben (Auftrag des Gründers 14.12.2026; ab 2.67 „Arbeitspakete ohne Außenwirkung“,
  // Freigabe 31.12.2026) – nie Freigeben oder Veröffentlichen
  expect(r.grantable).toEqual(["kat.fristen", "kat.wissen", "kat.widerspruch", "kat.entwuerfe", "kat.pakete"]);
  expect(r.frozen).toBe(true);
  expect(r.add).toMatchObject({ ok: false });
  expect(r.pending).toBe(0); // kein Vorschlag „Automatische Freigabe erlauben?“ mehr
  expect(r.autoLog).toBe(0);
  // Oberfläche: keine Auswahl zum Erteilen; alte Berechtigung als abgeschaltet erkennbar und widerrufbar
  await nav(page, "more");
  await page.click('button[data-a="auto"]');
  await expect(page.locator("#auNoGrant")).toContainText("ausschließlich durch dich");
  await expect(page.locator("#au-act")).toHaveCount(0);
  await expect(page.locator('button[data-a="auGrant"]')).toHaveCount(0);
  await expect(page.locator("#sheet")).toContainText("Nicht mehr zulässig: Instagram-Beitrag freigeben");
  await expect(page.locator("#sheet")).toContainText("Abgeschaltet – nur du gibst frei");
  await page.click('button[data-a="auRevoke"][data-id="gAltApprove"]');
  await expectToast(page, "widerrufen");
  const gr = (await state(page)).grants;
  expect(gr).toHaveLength(1);
  expect(gr[0].revokedAt).toBeTruthy(); // Widerruf bleibt nachvollziehbar
  // Freigabe durch dich im Studio funktioniert unverändert
  await page.evaluate(async () => {
    const p = S.studio.posts.find((x) => x.title === "Eins");
    await act("post.approve", "gruender", () => (approvePost(p), { ok: true, detail: p.title }));
    await save();
  });
  expect((await state(page)).studio.posts.find((p) => p.title === "Eins").status).toBe("freigegeben");
  expect(g.errors).toEqual([]);
});

test("Stufe 3 bleibt gesperrt; keine Berechtigung erteilbar; manipulierte oder eingehende Berechtigungen werden verworfen", async ({ page }) => {
  await seed(page, { state: brandOk(v2State()) });
  const r = await page.evaluate(async () => {
    const a = addGrant("price.change", addDays(today(), 10), 1);
    const b = addGrant("post.approve", addDays(today(), 10), 1);
    const c = addGrant("post.publish", addDays(today(), 10), 1);
    // manipulierter Eintrag (z. B. aus einem Backup oder von einem älteren Gerät) wird verworfen
    const inc = cleanIncoming({ memory: [], tasks: [], grants: [{ id: "g1", action: "payment.trigger", until: "2099-01-01", max: 50 }, { id: "g2", action: "post.publish", until: "2026-03-20", max: 2, updatedAt: 5 }, { id: "g3", action: "post.approve", until: "2026-03-20", max: 2, updatedAt: 5 }] }, []);
    return { a: a.ok, b: b.ok, c: c.ok, inc: inc.grants.map((x) => x.action), lvl3: mayRun("payment.trigger", "auto").ok, grants: S.grants.length };
  });
  expect(r).toEqual({ a: false, b: false, c: false, inc: [], lvl3: false, grants: 0 });
});

test("Zyklus läuft beim Start und ist unter „Mehr › Autonomie“ nachvollziehbar", async ({ page }) => {
  const s = brandOk(v2State());
  s.meetup = { date: "2026-03-12", place: "Testort", goal: "", note: "", updatedAt: 1 };
  await seed(page, { state: s });
  const last = await kv(page, "cycle-last");
  expect(last.reason).toBe("start");
  expect(last.steps.find((x) => x.k === "entwuerfe").n).toBe(1); // Meetup-Ankündigung
  await nav(page, "more");
  await page.click('button[data-a="auto"]');
  await expect(page.locator("#cycle")).toContainText("5. Entwürfe erstellen");
  await expect(page.locator("#cycle")).toContainText("Meetup-Ankündigung");
  await expect(page.locator("#sheet")).toContainText("Preise festlegen oder ändern");
  await expect(page.locator("#sheet")).toContainText("nie automatisch");
  // Zweiter Start: keine doppelten Entwürfe, kein Protokoll-Rauschen
  await page.reload();
  await page.waitForFunction(() => window.VL_READY === true); // Startablauf abgeschlossen
  expect((await state(page)).studio.posts).toHaveLength(1);
  expect(await page.evaluate(() => ACTIONS.filter((a) => a.name === "studio.autoDraft").length)).toBe(1);
});

test("Geplante Claude-Aufgabe: Auftrag (Instagram + Wochenanalyse) ohne Vertrauliches, Rückgabe nur als Entwürfe und Vorschläge, einmalig", async ({ browser }) => {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), BASE);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  const s = brandOk(v2State());
  s.memory.push({ id: "m-int", cat: "Geschäftsmodell", title: "Interne Kalkulation Zebra", text: "vertraulich", status: "confirmed", active: true, private: false, date: "2026-01-01", updatedAt: 1 });
  s.memory.push({ id: "m-priv", cat: "Ziele", title: "Privates Detail Okapi", text: "x", status: "confirmed", active: true, private: true, date: "2026-01-01", updatedAt: 1 });
  s.memory.push({ id: "m-app", cat: "App", title: "Profil mit Interessen", text: "Man gibt Interessen an.", status: "confirmed", active: true, private: false, date: "2026-01-01", updatedAt: 1 });
  await seed(page, { state: s });
  await nav(page, "more");
  await page.click('button[data-a="auto"]');
  await page.click('button[data-a="auTaskSetup"]');
  const tk = await page.locator("#auTk").inputValue();
  expect(tk).toMatch(/^[0-9a-f]{64}$/);
  // Auftrag wird beim Einrichten sofort bereitgestellt; die geplante Aufgabe (Node, wie in der Claude-Umgebung) holt ihn
  await expect.poll(() => holen(BASE, tk).then((p) => p && p.version)).toBe(2);
  const pkg = await holen(BASE, tk);
  expect(pkg.studio.slots.length).toBeGreaterThan(3);
  expect(pkg.studio.prompt).toContain("Profil mit Interessen");
  expect(pkg.analyse.prompt).toContain("vivalink-actions");
  expect(pkg.analyse.report).toContain("Wochenbericht");
  const all = JSON.stringify(pkg);
  expect(all).not.toContain("Zebra"); // Geschäftsmodell-Interna
  expect(all).not.toContain("Okapi"); // vertraulich
  expect(all).not.toContain("kontakt@example.invalid");
  // Ohne oder mit falschem Token: kein Zugriff
  expect(await holen(BASE, "f".repeat(64))).toBeNull();
  expect((await fetch(BASE + "/v1/task/out")).status).toBe(401);
  // Ergebnis prüfen und abgeben
  const res = {
    posts: { format: "vivalink-studio-plan", version: 1, posts: pkg.studio.slots.slice(0, 2).map((x, i) => ({ ...x, title: "KI-Aufgabe " + i, hook: "Einstieg " + ["eins", "zwei"][i], slides: [{ template: "frage", title: "Frage " + i }], caption: "Text vivalink.me" })) },
    analysis: { text: "Kurzfazit: Die Woche war ruhig. Empfehlung: Meetup-Orte erweitern. Annahme: mehr Auswahl erhöht Anmeldungen.", actions: { format: "vivalink-actions", version: 1, tasks: [{ title: "Zwei neue Meetup-Orte anfragen", prio: "hoch", area: "Meetup", dueDays: 5, why: "Mehr Auswahl" }, { title: "Teilnahmepreis prüfen", prio: "mittel", area: "Finanzen", dueDays: 7, why: "Kosten" }] } },
  };
  expect(pruefen(res)).toEqual([]);
  expect(pruefen({ posts: { posts: [{}] } }).length).toBeGreaterThan(0);
  await abgeben(BASE, res, pkg.id, tk);
  await page.click('button[data-a="auTaskIn"]');
  await expectToast(page, "2 Entwürfe, Wochenanalyse, 2 Aufgabenvorschläge übernommen");
  let st = await state(page);
  expect(st.studio.posts.filter((p) => p.source === "ki-aufgabe").map((p) => p.status)).toEqual(["entwurf", "entwurf"]);
  expect(st.memory.find((m) => m.title.startsWith("KI-Wochenanalyse"))).toMatchObject({ status: "estimate" });
  expect(st.tasks.some((t) => t.title.includes("Meetup-Orte"))).toBe(false); // Vorschläge, noch keine Aufgaben
  // Postfach „in“ wurde geleert; erneutes Abholen bringt nichts doppelt
  await page.click('button[data-a="auTaskIn"]');
  await expectToast(page, "keine neuen Ergebnisse");
  // Vorschläge erscheinen unter „Entscheidungen für dich“ und werden erst nach Auswahl angelegt
  await page.click('#sheet button[data-a="close"]');
  await nav(page, "home");
  await page.locator("#decide .todo", { hasText: "KI-Vorschläge prüfen: 2" }).click();
  await page.click('button[data-a="ansApply"]');
  await expectToast(page, "2 Aufgaben angelegt");
  st = await state(page);
  expect(st.tasks.find((t) => t.title === "Zwei neue Meetup-Orte anfragen")).toBeTruthy();
  expect(st.tasks.find((t) => t.title === "Entscheidung: Teilnahmepreis prüfen")).toMatchObject({ decision: true });
  await nav(page, "home");
  await expect(page.locator("#decide")).not.toContainText("KI-Vorschläge prüfen");
  // Der Server sieht kein Token im Klartext
  const dump = JSON.stringify(await (await page.request.get(BASE + "/__store-dump")).json());
  expect(dump).not.toContain(tk);
  await ctx.close();
});

test("Zyklus holt Ergebnisse selbst ab und erneuert den Auftrag höchstens alle 20 Stunden", async ({ browser }) => {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), BASE);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  await seed(page, { state: brandOk(v2State()) });
  const tk = await page.evaluate(async () => (await taskSetup()).token);
  await page.evaluate(() => runCycle("test"));
  const first = (await holen(BASE, tk)).id;
  await page.evaluate(() => runCycle("test"));
  expect((await holen(BASE, tk)).id).toBe(first); // nicht erneut innerhalb von 20 Stunden
  await abgeben(BASE, { analysis: { text: "Eine ausreichend lange künstliche Analyse für den automatischen Abruf im Zyklus." } }, first, tk);
  const rep = await page.evaluate(() => runCycle("test"));
  expect(rep.steps[0].note).toContain("Wochenanalyse");
  await page.clock.setFixedTime(new Date(NOW.getTime() + 21 * 3600e3));
  await page.evaluate(() => runCycle("test"));
  expect((await holen(BASE, tk)).id).not.toBe(first);
  await ctx.close();
});
