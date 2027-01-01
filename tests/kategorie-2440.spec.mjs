// Version 2.44.0: Kategorie-Freigaben (Auftrag des Gründers 14.12.2026, §8). Standardmäßig aus; einzeln einschaltbar und
// widerrufbar; eine Kategorie schließt keine andere ein; Not-Aus stoppt alles; Ausgeschlossenes bleibt ausgeschlossen.
// Nur künstliche Daten (Musterstadt).
import { test, expect } from "@playwright/test";
import { guard, open, nav, state } from "./helpers.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const KAT = ["kat.fristen", "kat.wissen", "kat.widerspruch", "kat.entwuerfe", "kat.pakete"]; // ab 2.67: Arbeitspakete (Freigabe 31.12.2026)

/* Überfällige Aufgabe (t-od), leeres Ziel (nur Zielvorschlag möglich), fehlende Region (aus bestätigtem Eintrag), unbelegter Rückblick */
async function szenario(page) {
  await page.evaluate(async (d) => {
    const mem = (id, cat, title, text) => ({ id, cat, title, text, status: "confirmed", active: true, private: false, date: d.m5, createdAt: 1, updatedAt: 1 });
    S.memory.push(mem("x1", "App", "Kunden-App Stand", "Die neue Kunden-App ist noch nicht veröffentlicht (Testangabe)."), mem("x2", "Strategie", "Startregion", "Vivalink startet zuerst in Musterstadt (Testangabe)."), mem("x3", "Ziele", "Operatives Ziel", ""));
    S.tasks = [
      { id: "a1", title: "Raum für den Spieleabend anfragen", prio: "hoch", area: "Meetup", due: d.p2, done: false, updatedAt: Date.now() },
      { id: "a4", title: "Testtext Webseite", prio: "mittel", area: "Webseite", due: d.m3, done: false, updatedAt: Date.now() },
    ];
    S.meetup = { date: d.m10, place: "", goal: "" };
    S.studio.brand.region = "";
    S.studio.posts.push({ id: "p1", title: "Rückblick letztes Meetup", caption: "Was für ein Abend! Danke an alle.", auto: "rueckblick", kind: "post", status: "entwurf", date: d.p3, updatedAt: Date.now(), createdAt: Date.now() });
    await save();
    render();
  }, { m5: day(-5), m3: day(-3), m10: day(-10), p2: day(2), p3: day(3) });
}
const stand = (page) =>
  page.evaluate(() => ({ a4: S.tasks.find((t) => t.id === "a4").due, region: S.studio.brand.region, ziel: S.memory.find((m) => m.id === "x3").text, p1: S.studio.posts.find((p) => p.id === "p1").status, kat: ACTIONS.filter((a) => /^kat\./.test(a.name)).map((a) => a.name + ":" + a.by + ":" + a.ok + ":" + !!a.grant) }));
async function oeffneKat(page) {
  await nav(page, "more");
  await page.click('button[data-a="auto"]');
  await expect(page.locator("#auKat")).toBeVisible();
}

test("Kategorie-Freigaben: alle aus, vollständig erklärt; ohne Freigabe übernimmt der Lauf nichts davon", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  const r = await page.evaluate(() => ({ keys: Object.keys(GRANTABLE), live: liveGrants().length, lvl: Object.keys(GRANTABLE).map((k) => POLICY[k].lvl) }));
  expect(r.keys).toEqual(KAT);
  expect(r.live).toBe(0);
  expect(r.lvl).toEqual([2, 2, 2, 2, 2]); // ohne Freigabe nie automatisch
  const vorher = await stand(page);
  const R = await page.evaluate(async () => {
    const R = await managementLauf({ by: "auto", force: true });
    return { vb: R.vorbereitet.map((x) => x.fid), erl: R.erledigt.filter((x) => x.kat).length };
  });
  expect(R.erl).toBe(0);
  expect(R.vb).toEqual(expect.arrayContaining(["t-od", "kx-region"]));
  const nachher = await stand(page);
  expect([nachher.a4, nachher.region, nachher.ziel]).toEqual([vorher.a4, vorher.region, vorher.ziel]);
  expect(nachher.kat).toEqual([]);
  // Anzeige: jede Kategorie mit Darf / Nimmt dir ab / Risiko / Rückgängig / Ausgeschlossen, Status „aus“
  await oeffneKat(page);
  const karten = page.locator("#auKat details.kat[data-kat]");
  await expect(karten).toHaveCount(KAT.length);
  for (let i = 0; i < KAT.length; i++) {
    const k = karten.nth(i);
    await k.locator("summary").click();
    for (const w of ["Darf:", "Nimmt dir ab:", "Risiko:", "Rückgängig:", "Ausgeschlossen:"]) await expect(k).toContainText(w);
    await expect(k.locator("summary .chip")).toHaveText("aus");
    await expect(k.locator('button[data-a="auKat"]')).toBeVisible();
  }
  await expect(page.locator("#auKat")).toContainText("Nie freigebbar:");
  await expect(page.locator("#auKat")).toContainText("Veröffentlichen, E-Mails, Direktnachrichten, Zahlungen");
  await expect(page.locator("#auKat")).toContainText("Läuft schon ohne Freigabe");
  // Darstellung auf iPhone/iPad: kein waagerechtes Überlaufen, Tippflächen groß genug
  const lay = await page.evaluate(() => {
    const sh = document.querySelector("#sheet");
    const b = [...document.querySelectorAll('#auKat button[data-a="auKat"]')].map((x) => x.getBoundingClientRect());
    return { over: sh.scrollWidth - sh.clientWidth, minH: Math.min(...b.map((x) => x.height)), right: Math.max(...b.map((x) => x.right)), vw: innerWidth };
  });
  expect(lay.over).toBeLessThanOrEqual(1);
  expect(lay.minH).toBeGreaterThanOrEqual(32);
  expect(lay.right).toBeLessThanOrEqual(lay.vw);
  expect(g.errors).toEqual([]);
});

test("Kategorie einschalten (nur durch dich): Lauf übernimmt genau diese Kategorie, mit Rückgängig-Punkt und Protokoll; Widerruf stoppt sie", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  const vorher = await stand(page);
  await oeffneKat(page);
  const k = page.locator('#auKat details.kat[data-kat="kat.fristen"]');
  await k.locator("summary").click();
  await k.locator('select').selectOption("7");
  await k.locator('button[data-a="auKat"]').click();
  await expect(page.locator('#auKat details.kat[data-kat="kat.fristen"] summary .chip')).toContainText("aktiv bis");
  const gr = (await state(page)).grants.filter((x) => !x.revokedAt);
  expect(gr.map((x) => x.action)).toEqual(["kat.fristen"]);
  expect(gr[0].until).toBe(day(7));
  // ab 2.45: Einschalten löst sofort die gezielte Prüfung aus (vorher erst beim nächsten Lauf, bis zu 6 Stunden später)
  await expect(page.locator("#toast")).toContainText("1 vorbereitete Arbeit(en) sofort selbst übernommen");
  const r = await page.evaluate(async () => {
    const R = LAUF_ZULETZT;
    const pt = await kvGet("pre-import");
    const last = await kvGet("lauf-last");
    const nochmal = await managementLauf({ by: "auto", force: true }); // nichts doppelt
    return { by: R.by, lastBy: last.by, doppelt: nochmal.erledigt.filter((x) => x.kat).length, erl: R.erledigt.filter((x) => x.kat).map((x) => x.kat + ":" + x.ergebnis), vb: R.vorbereitet.map((x) => x.fid), punkt: pt && pt.label, a4vorher: pt && pt.data.tasks.find((t) => t.id === "a4").due, andere: ["plan.apply", "kat.wissen", "kat.entwuerfe", "post.approve", "post.publish"].map((n) => mayRun(n, "auto").ok) };
  });
  expect(r.erl).toEqual(["kat.fristen:geprüft: Hinweis danach erledigt"]);
  expect([r.by, r.lastBy, r.doppelt]).toEqual(["freigabe", "freigabe", 0]);
  expect(r.punkt).toMatch(/Kategorie-Freigabe/); // Rückgängig-Punkt vor der Übernahme, mit dem alten Stand
  expect(r.a4vorher).toBe(vorher.a4);
  expect(r.vb).toContain("kx-region"); // andere Kategorie bleibt nur vorbereitet
  expect(r.andere).toEqual([false, false, false, false, false]); // schließt keine weitere Berechtigung ein
  const nachher = await stand(page);
  expect(nachher.a4).not.toBe(vorher.a4);
  expect(nachher.a4 >= day(0)).toBe(true);
  expect([nachher.region, nachher.ziel, nachher.p1]).toEqual([vorher.region, vorher.ziel, vorher.p1]);
  expect(nachher.kat).toEqual(["kat.fristen:auto:true:true"]);
  // Widerruf in der Oberfläche → neue überfällige Aufgabe bleibt unverändert
  await page.click('#auKat details.kat[data-kat="kat.fristen"] summary');
  await page.click('#auKat details.kat[data-kat="kat.fristen"] button[data-a="auRevoke"]');
  await expect(page.locator('#auKat details.kat[data-kat="kat.fristen"] summary .chip')).toHaveText("aus");
  const r2 = await page.evaluate(async (m2) => {
    S.tasks.push({ id: "a5", title: "Zweite Testaufgabe", prio: "mittel", area: "Test", due: m2, done: false, updatedAt: Date.now() });
    await save();
    const R = await managementLauf({ by: "auto", force: true });
    return { due: S.tasks.find((t) => t.id === "a5").due, erl: R.erledigt.filter((x) => x.kat).length, mr: mayRun("kat.fristen", "auto").ok };
  }, day(-2));
  expect(r2).toEqual({ due: day(-2), erl: 0, mr: false });
  expect(g.errors).toEqual([]);
});

test("Kategorie „Wissen“: nur aus bestätigten Einträgen, nie Zielvorschläge; Not-Aus stoppt; Einschalten nur durch dich, höchstens 3 Monate", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  const r = await page.evaluate(async () => {
    const auto = await act("grant.manage", "auto", () => addGrant("kat.wissen", addDays(today(), 10), 5));
    const lang = addGrant("kat.wissen", addDays(today(), 120), 5);
    const fremd = addGrant("kat.alles", addDays(today(), 10), 5);
    const ok = await act("grant.manage", "gruender", () => addGrant("kat.wissen", addDays(today(), 30), 20));
    // Not-Aus: trotz aktiver Kategorie keine Ausführung
    AGENT.status = { einstellungen: { notaus: true } };
    const Rn = await managementLauf({ by: "auto", force: true });
    const regNot = S.studio.brand.region;
    AGENT.status = null;
    const R = await managementLauf({ by: "auto", force: true });
    return { auto: auto.ok, lang: lang.ok, fremd: fremd.ok, ok: ok.ok, notErl: Rn.erledigt.filter((x) => x.kat).length, regNot, erl: R.erledigt.filter((x) => x.kat).map((x) => x.kat), region: S.studio.brand.region, ziel: S.memory.find((m) => m.id === "x3").text, a4: S.tasks.find((t) => t.id === "a4").due };
  });
  expect([r.auto, r.lang, r.fremd, r.ok]).toEqual([false, false, false, true]);
  expect([r.notErl, r.regNot]).toEqual([0, ""]);
  expect(r.erl).toEqual(["kat.wissen"]);
  expect(r.region).toBe("Musterstadt"); // aus dem bestätigten Eintrag
  expect(r.ziel).toBe(""); // Zielvorschlag der App wird nie selbst übernommen
  expect(r.a4).toBe(day(-3)); // Fristen-Kategorie ist aus
  expect(g.errors).toEqual([]);
});
