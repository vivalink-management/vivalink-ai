// ab 2.62: Die Management AI erkennt selbst, wann Instagram-Entwürfe nötig sind (freie Veröffentlichungstage der
// nächsten 10 Tage), und lässt sie im Hintergrund von der eigenen KI schreiben – höchstens einmal täglich, nur Entwürfe,
// abschaltbar. Dazu feste Qualitätsbewertung (Fakten, Platzhalter, Stil, Wiederholung, Format), gemessene
// Nachbearbeitung und ein Blindvergleich eigene KI ↔ Claude ohne Wochen zu warten. KI-Worker ist eine Attrappe;
// nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, seed, nav, state, kv, expectToast } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const NOW = new Date("2026-03-02T09:00:00"); // Montag
const VID = "0123456789abcdef0123456789abcdef",
  TOK = "ab".repeat(32);
const SYNC = { vid: VID, token: TOK, mk: "x", kv: 1, version: 1, devices: {} };
function brandOk(s, posts = []) {
  s.studio = { brand: { region: "Testregion", signup: "Registrierung über die Test-Website", signupStatus: "bestaetigt", colorsConfirmed: true, website: "vivalink.me" }, settings: {}, posts, learned: {} };
  return s;
}
const WORT = ["null", "eins", "zwei", "drei", "vier"]; // Ziffern im Text wären unbelegte Zahlen (Prüfhinweis)
const post = (date, i, caption) => ({
  date,
  time: "18:00",
  pillar: "community",
  type: "einzelbild",
  title: "Testbeitrag eigene KI " + WORT[i],
  hook: "Einstieg Nummer " + WORT[i] + " für den Test",
  slides: [{ template: "frage", title: "Was verbindet dich mit Testregion?", text: "Schreib es in die Kommentare" }],
  caption: caption || "Testcaption " + WORT[i] + ". Freundlich und natürlich, ohne Versprechen.\n\nMehr auf vivalink.me",
  hashtags: ["#Vivalink", "#NeueLeute", "#Testregion"],
  facts: ["F1"],
});
const termine = (b) => {
  const u = b.messages[1].content;
  const t = u.slice(u.indexOf("TERMINE (je ein Beitrag)"), u.indexOf("BISHERIGE BEITRÄGE"));
  return [...t.matchAll(/^\d+\. (\d{4}-\d\d-\d\d)/gm)].map((m) => m[1]);
};
async function mitKi(page, antwort) {
  const sent = [];
  await page.addInitScript(() => (window.VL_KI_URL = "http://127.0.0.1:4173/ki-test"));
  await page.route("**/ki-test/**", async (route) => {
    const r = route.request();
    if (r.method() !== "POST") return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    const b = JSON.parse(r.postData());
    sent.push(b);
    await route.fulfill(typeof antwort === "function" ? antwort(b) : antwort);
  });
  return sent;
}
const antwortFuerTermine = (b) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ text: JSON.stringify({ posts: termine(b).map((d, i) => post(d, i + 1)) }) }) });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test("2.62 Bedarf erkannt: eigene KI schreibt nach dem Start selbstständig Entwürfe für freie Termine – einmal täglich, nichts freigegeben", async ({ page }) => {
  const g = await guard(page);
  const sent = await mitKi(page, antwortFuerTermine);
  await seed(page, { state: brandOk(v2State()), "sync-config": SYNC, "ki-config": { on: true, freigaben: {} } });
  // Bedarf: freie Veröffentlichungstage der nächsten 10 Tage (fest berechnet, ohne KI)
  const bedarf = await page.evaluate(() => instaKiBedarf().map((s) => s.date));
  expect(bedarf.length).toBeGreaterThan(0);
  for (const d of bedarf) expect(d >= "2026-03-02" && d <= "2026-03-12").toBe(true);
  // Hintergrund nach dem Start: genau ein Aufruf, höchstens 2 Termine, die frühesten freien
  await expect.poll(async () => ((await kv(page, "insta-ki-auto")) || {}).angelegt, { timeout: 15_000 }).toBe(2);
  expect(sent.length).toBe(1);
  expect(termine(sent[0])).toEqual(bedarf.filter((d) => d.startsWith(bedarf[0].slice(0, 7))).slice(0, 2));
  const S1 = await state(page);
  const eig = S1.studio.posts.filter((p) => p.source === "eigene-ki" && !p.deleted);
  expect(eig.length).toBe(2);
  for (const p of eig) expect(p.status).toBe("entwurf"); // nie freigegeben oder veröffentlicht
  // gespeichert (überlebt Neuladen) und protokolliert als selbstständige Handlung
  const acts = await kv(page, "actions");
  expect(acts.some((a) => a.name === "studio.kiDraft" && a.by === "auto" && a.ok)).toBe(true);
  // Originaltext gemerkt (nur auf dem Gerät) – Grundlage für die gemessene Nachbearbeitung
  const orig = await kv(page, "insta-original");
  for (const p of eig) expect(orig[p.id].src).toBe("eigene-ki");
  // Neu laden am selben Tag: kein zweiter Aufruf
  await page.reload();
  await page.waitForFunction(() => window.VL_READY === true);
  await page.waitForTimeout(5500);
  expect(sent.length).toBe(1);
  expect((await state(page)).studio.posts.filter((p) => p.source === "eigene-ki" && !p.deleted).length).toBe(2);
  // Anzeige im Studio
  await nav(page, "studio");
  const karte = page.locator('[data-ik="auto"]');
  await expect(karte).toContainText("Selbstständig schreiben");
  await expect(karte).toContainText("2 Entwürfe angelegt");
  await expect(karte).toContainText("Eigene KI: ");
  expect(g.errors).toEqual([]);
});

test("2.62 Kein Aufruf ohne Markenprofil, ohne eingeschaltete KI oder wenn ausgeschaltet; Schalter im Studio", async ({ page }) => {
  const g = await guard(page);
  const sent = await mitKi(page, antwortFuerTermine);
  // a) Markenprofil unvollständig (keine Region): kein Bedarf, kein Aufruf
  const s = brandOk(v2State());
  s.studio.brand.region = "";
  await seed(page, { state: s, "sync-config": SYNC, "ki-config": { on: true, freigaben: {} } });
  await page.waitForTimeout(5500);
  expect(sent.length).toBe(0);
  await nav(page, "studio");
  await expect(page.locator('[data-ik="auto"]')).toContainText("Wartet auf das Markenprofil");
  // b) Markenprofil vollständig, aber KI-Gegenstelle aus: kein Aufruf, kein Durchgang vermerkt
  await page.evaluate(async () => {
    S.studio.brand.region = "Testregion";
    await save();
    await kvPut("ki-config", { on: false, freigaben: {} });
  });
  await page.reload();
  await page.waitForFunction(() => window.VL_READY === true);
  await page.waitForTimeout(5500);
  expect(sent.length).toBe(0);
  expect(((await kv(page, "insta-ki-auto")) || {}).tag).toBeUndefined();
  // c) KI an, aber im Studio ausgeschaltet: kein Aufruf
  await nav(page, "studio");
  await page.click('[data-ik="auto"] button[data-a="stIkAuto"]');
  await expectToast(page, "ausgeschaltet");
  expect((await kv(page, "insta-ki-auto")).aus).toBe(true);
  await expect(page.locator('[data-ik="auto"]')).toContainText("Ausgeschaltet");
  await page.evaluate(() => kvPut("ki-config", { on: true, freigaben: {} }));
  await page.reload();
  await page.waitForFunction(() => window.VL_READY === true);
  await page.waitForTimeout(5500);
  expect(sent.length).toBe(0);
  expect((await state(page)).studio.posts.filter((p) => !p.deleted)).toEqual([]);
  // wieder einschalten: Schalter wirkt (Durchgang beim nächsten Start)
  await nav(page, "studio");
  await page.click('[data-ik="auto"] button[data-a="stIkAuto"]');
  await expectToast(page, "eingeschaltet");
  expect((await kv(page, "insta-ki-auto")).aus).toBe(false);
  expect(g.errors).toEqual([]);
});

test("2.62 Feste Qualitätsbewertung: Fakten, Platzhalter, Wiederholung, Format; gemessene Nachbearbeitung; Vergleich nach Herkunft", async ({ page }) => {
  await seed(page, { state: brandOk(v2State()) });
  const r = await page.evaluate(() => {
    const T = S;
    const gut = makePost({ date: "2026-03-05", type: "einzelbild", pillar: "community", title: "Neue Kontakte", hook: "Wie lernst du neue Leute kennen?", caption: "Viele finden es schwer, neue Leute kennenzulernen. In kleiner Runde fällt das Gespräch leichter, weil jeder zu Wort kommt.\n\nWas hilft dir beim ersten Gespräch? Schreib es in die Kommentare.\n\nMehr auf vivalink.me", hashtags: ["#Vivalink", "#NeueLeute", "#Testregion"] }, "eigene-ki", T);
    const schlecht = makePost({ date: "2026-03-06", type: "karussell", pillar: "tipps", title: "Tipps", hook: "Tipps", caption: "Nur 15 Euro! [BITTE ERGÄNZEN: Ort]", slides: [{ title: "Eins", text: "kurz" }], hashtags: [] }, "ki-aufgabe", T);
    const qg = instaQualitaet(gut, T, "2026-03-02");
    const qs = instaQualitaet(schlecht, T, "2026-03-02");
    T.studio.posts.push(gut, schlecht);
    const kopie = makePost({ ...gut, date: "2026-03-09" }, "eigene-ki", T);
    const qk = instaQualitaet(kopie, T, "2026-03-02");
    T.studio.posts.push(kopie);
    gut.status = "freigegeben";
    const orig = { [gut.id]: { src: "eigene-ki", t: "ganz anderer ursprünglicher text der eigenen ki mit vielen wörtern", at: 1 } };
    const V = instaQualitaetVergleich(T, orig, "2026-03-02");
    return { qg, qs, qk, V, g0: ikGeaendert("a b c d", "a b c d"), g50: ikGeaendert("a b c d", "a b x y"), g100: ikGeaendert("a b", "x y") };
  });
  expect(r.qg.fakten).toBe(0);
  expect(r.qg.platzhalter).toBe(0);
  expect(r.qg.format).toEqual([]);
  expect(r.qs.fakten).toBeGreaterThan(0); // erfundener Preis
  expect(r.qs.platzhalter).toBe(1);
  expect(r.qs.format).toContain("Karussell mit weniger als 3 gefüllten Folien");
  expect(r.qs.nachbearbeitung).toBe(true);
  expect(r.qs.punkte).toBeLessThan(r.qg.punkte);
  expect(r.qs.punkte).toBeGreaterThanOrEqual(0);
  expect(r.qk.wiederholung).toBeGreaterThanOrEqual(60); // fast gleicher Text → Wiederholung
  expect(r.qk.gruende).toContain("ähnelt einem Beitrag der letzten 60 Tage");
  expect([r.g0, r.g50, r.g100]).toEqual([0, 50, 100]);
  expect(r.V.ki.n).toBe(2);
  expect(r.V.claude.n).toBe(1);
  expect(r.V.ki.gemessen).toBe(1);
  expect(r.V.ki.geaendert).toBeGreaterThan(50);
  expect(r.V.aussage).toContain("nicht belastbar");
});

test("2.62 Blindvergleich: eigene KI schreibt zu Claude-Entwürfen Alternativen (nicht als Beitrag), Urteil ohne Herkunft, einmal je Woche", async ({ page }, info) => {
  const g = await guard(page);
  const sent = await mitKi(page, antwortFuerTermine);
  await seed(page, { state: brandOk(v2State()), "sync-config": SYNC, "ki-config": { on: true, freigaben: {} }, "insta-ki-auto": { tag: "2026-03-02" } });
  // zwei Entwürfe der Claude-Aufgabe für die nächsten freien Termine
  const daten = await page.evaluate(async () => {
    const sl = planSlots(sm()).slice(0, 2);
    const posts = sl.map((x, i) => ({ date: x.date, time: "18:00", pillar: "community", type: "einzelbild", title: "Claude Testbeitrag " + ["eins", "zwei"][i], hook: "Einstieg von Claude", caption: "Ein Text der Claude-Aufgabe zum Vergleich. Freundlich und ruhig.\n\nMehr auf vivalink.me", hashtags: ["#Vivalink", "#NeueLeute", "#Testregion"] }));
    const r = importPlan(JSON.stringify({ posts }), S, "ki-aufgabe");
    await save();
    await kvPut("insta-vergleich", null);
    return r.added.map((p) => p.date);
  });
  expect(daten.length).toBe(2);
  await page.reload();
  await page.waitForFunction(() => window.VL_READY === true);
  await expect.poll(async () => (((await kv(page, "insta-vergleich")) || {}).proben || []).length, { timeout: 15_000 }).toBe(2);
  expect(sent.length).toBe(1);
  expect(termine(sent[0])).toEqual(daten);
  const V = await kv(page, "insta-vergleich");
  for (const p of V.proben) {
    expect(p.eigen.text).toContain("Testbeitrag eigene KI");
    expect(p.claude.text).toContain("Claude Testbeitrag");
    expect(p.urteil).toBeNull();
  }
  // Alternativen wurden NICHT als Beiträge angelegt
  const S1 = await state(page);
  expect(S1.studio.posts.filter((p) => !p.deleted).length).toBe(2);
  expect(S1.studio.posts.some((p) => p.source === "eigene-ki")).toBe(false);
  // Urteil in der Ansicht: Herkunft erst danach; Zuordnung A/B entspricht der gespeicherten Reihenfolge
  await nav(page, "studio");
  const vg = page.locator('[data-ik="vergleich"]');
  await expect(vg).toContainText("welcher Text ist besser");
  await vg.locator("summary", { hasText: "Text A" }).first().click();
  const offen = (await kv(page, "insta-vergleich")).proben.find((p) => !p.urteil); // die Ansicht zeigt die erste offene Probe
  await expect(vg.locator(".ikText").first()).toContainText(offen.eigeneZuerst ? "Testbeitrag eigene KI" : "Claude Testbeitrag");
  // Layout: kein waagerechtes Überlaufen, Knöpfe groß genug
  const lay = await page.evaluate(() => ({ sw: document.scrollingElement.scrollWidth, w: innerWidth, h: [...document.querySelectorAll('[data-ik="vergleich"] button')].map((b) => b.getBoundingClientRect().height) }));
  expect(lay.sw).toBeLessThanOrEqual(lay.w);
  for (const h of lay.h) expect(h).toBeGreaterThanOrEqual(32);
  await vg.locator('button[data-w="A"]').first().click(); // ab 2.63 alle offenen Proben gebündelt; die erste ist die gezeigte
  await expectToast(page, offen.eigeneZuerst ? "von der eigenen KI" : "von Claude");
  const V2 = await kv(page, "insta-vergleich");
  const be = V2.proben.find((p) => p.id === offen.id);
  expect(be.urteil).toBe(offen.eigeneZuerst ? "eigen" : "claude");
  await expect(page.locator('[data-ik="vergleich"]')).toContainText("1 bewertet");
  // zweites Urteil für dieselbe Probe nicht möglich
  expect(await page.evaluate((id) => instaVergleichUrteil(id, "B"), offen.id)).toEqual({ ok: false, error: "Vergleich nicht offen" });
  // solange eine Probe offen ist (ab 2.63 statt „innerhalb einer Woche“), keine neue
  await page.reload();
  await page.waitForFunction(() => window.VL_READY === true);
  await page.waitForTimeout(5500);
  expect(sent.length).toBe(1);
  if (info.project.name === "chromium-iphone") await page.screenshot({ path: info.outputPath("vergleich-iphone.png") });
  expect(g.errors).toEqual([]);
});

test("2.63 Blindvergleich gebündelt: alle offenen Proben auf einmal, nächste Probe erst nach allen Urteilen (frühestens am Folgetag), Ende nach 6 Urteilen", async ({ page }, info) => {
  const g = await guard(page);
  const sent = await mitKi(page, antwortFuerTermine);
  await seed(page, { state: brandOk(v2State()), "sync-config": SYNC, "ki-config": { on: true, freigaben: {} }, "insta-ki-auto": { tag: "2026-03-02" } });
  await page.evaluate(async () => {
    const posts = planSlots(sm())
      .slice(0, 4)
      .map((x, i) => ({ date: x.date, time: "18:00", pillar: "community", type: "einzelbild", title: "Claude Testbeitrag " + ["eins", "zwei", "drei", "vier"][i], hook: "Einstieg von Claude", caption: "Ein Text der Claude-Aufgabe zum Vergleich. Freundlich und ruhig.\n\nMehr auf vivalink.me", hashtags: ["#Vivalink", "#NeueLeute", "#Testregion"], facts: ["F1"] }));
    importPlan(JSON.stringify({ posts }), S, "ki-aufgabe");
    await save();
    await kvPut("insta-vergleich", null);
  });
  await page.reload();
  await page.waitForFunction(() => window.VL_READY === true);
  await expect.poll(async () => (((await kv(page, "insta-vergleich")) || {}).proben || []).length, { timeout: 15_000 }).toBe(2);
  await nav(page, "studio");
  const vg = page.locator('[data-ik="vergleich"]');
  await expect(vg.locator("[data-ikp]")).toHaveCount(2); // beide Paare gleichzeitig
  await expect(vg.locator('[data-ik="buendel"]')).toContainText("2 Vergleiche offen");
  if (info.project.name === "chromium-iphone") await vg.screenshot({ path: info.outputPath("vergleich-buendel-iphone.png") });
  const lay = await page.evaluate(() => ({ sw: document.scrollingElement.scrollWidth, w: innerWidth }));
  expect(lay.sw).toBeLessThanOrEqual(lay.w);
  for (const w of ["A", "gleich"]) {
    await vg.locator(`[data-ikp] button[data-w="${w}"]`).first().click();
    await expect(vg.locator("[data-ikp]")).toHaveCount(w === "A" ? 1 : 0);
  }
  await expect(vg).toContainText("Noch 4 Urteil(e)");
  // am selben Tag keine neue Probe, auch nach Neustart
  await page.reload();
  await page.waitForFunction(() => window.VL_READY === true);
  await page.waitForTimeout(5500);
  expect(sent.length).toBe(1);
  // nächster Tag: alle bewertet → neue Probe für die übrigen Claude-Entwürfe
  const r = await page.evaluate(() => instaVergleichProbe(S, addDays(today(), 1)));
  expect(r).toMatch(/Vergleichsprobe/);
  expect(sent.length).toBe(2);
  // mit 6 Urteilen ist der Vergleich abgeschlossen: keine weitere Probe, Hinweis sichtbar
  await page.evaluate(async () => {
    const V = await kvGet("insta-vergleich");
    for (const p of V.proben) p.urteil = p.urteil || "gleich";
    const fehlt = Math.max(0, 6 - V.proben.length);
    V.proben.push(...Array.from({ length: fehlt }, (_, i) => i).map((i) => ({ id: "x" + i, postId: "x" + i, datum: today(), eigeneZuerst: true, eigen: { text: "e", punkte: 80 }, claude: { text: "c", punkte: 80 }, urteil: "eigen" })));
    await kvPut("insta-vergleich", V);
  });
  expect(await page.evaluate(() => instaVergleichProbe(S, addDays(today(), 3)))).toBeNull();
  expect(sent.length).toBe(2);
  await page.evaluate(() => instaKiLaden());
  await nav(page, "home");
  await nav(page, "studio");
  await expect(page.locator('[data-ik="vergleichFertig"]')).toContainText("6 Urteile");
  expect(g.errors).toEqual([]);
});
