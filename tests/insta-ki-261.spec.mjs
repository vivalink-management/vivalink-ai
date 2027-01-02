// ab 2.61: Instagram-Beiträge mit der eigenen KI schreiben (KI-Worker der App, Attrappe) – statt den Auftrag von Hand in
// Claude oder ChatGPT einzufügen. Geprüft: höchstens 2 Termine je Durchgang, Nachrichten unter der Grenze des Workers,
// nur angefragte Termine übernommen, dieselbe Faktenprüfung, nur Entwürfe (nichts freigegeben/veröffentlicht),
// verständliche Meldungen ohne KI oder bei Fehlern, Zählung als „eigene KI“ in der Wochenarbeit. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, seed, nav, state, expectToast } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const NOW = new Date("2026-03-02T09:00:00"); // Montag
const VID = "0123456789abcdef0123456789abcdef",
  TOK = "ab".repeat(32);
function brandOk(s) {
  s.studio = { brand: { region: "Testregion", signup: "Registrierung über die Test-Website", signupStatus: "bestaetigt", colorsConfirmed: true, website: "vivalink.me" }, settings: {}, posts: [], learned: {} };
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
  caption: caption || "Testcaption " + WORT[i] + ". Freundlich und natürlich.\n\nMehr auf vivalink.me",
  hashtags: ["#Vivalink", "#NeueLeute"],
  facts: ["F1"],
});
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
const termine = (b) => {
  const u = b.messages[1].content;
  const t = u.slice(u.indexOf("TERMINE (je ein Beitrag)"), u.indexOf("BISHERIGE BEITRÄGE"));
  return [...t.matchAll(/^\d+\. (\d{4}-\d\d-\d\d)/gm)].map((m) => m[1]);
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test("2.61 Eigene KI schreibt höchstens 2 freie Termine: nur angefragte Termine, Faktenprüfung, nur Entwürfe", async ({ page }) => {
  const g = await guard(page);
  const sent = await mitKi(page, (b) => {
    const [d1, d2] = termine(b);
    // zwei passende Beiträge (einer mit erfundenem Preis), einer für einen nicht angefragten Termin, ein doppelter Termin
    const posts = [post(d1, 1, "Komm vorbei, Eintritt nur 15 Euro!\n\nMehr auf vivalink.me"), post(d2, 2), post("2026-03-30", 3), post(d1, 4)];
    return { status: 200, contentType: "application/json", body: JSON.stringify({ text: "```json\n" + JSON.stringify({ format: "vivalink-studio-plan", version: 1, posts }) + "\n```" }) };
  });
  await seed(page, { state: brandOk(v2State()), "sync-config": { vid: VID, token: TOK, mk: "x", kv: 1, version: 1, devices: {} }, "ki-config": { on: true, freigaben: {} }, "insta-ki-auto": { aus: true } }); // ab 2.62: hier nur der manuelle Weg – selbstständiges Schreiben (insta-ki-262) aus
  await nav(page, "studio");
  const frei = await page.evaluate(() => planSlots(sm()).length);
  await page.click('button[data-a="stPrompt"]');
  await expect(page.locator('#sheet [data-ik="ki"]')).toContainText("bis zu 2 Termine");
  await page.click('#sheet button[data-a="stKi"]');
  await expectToast(page, "2 von 2 Beiträgen von der eigenen KI als Entwurf angelegt");
  await expectToast(page, "1 mit Prüfhinweis");
  await expectToast(page, "2 für andere Termine verworfen");
  await expectToast(page, "noch " + (frei - 2) + " freie Termine");
  // Anfrage: 1 Aufruf, 2 Nachrichten unter der Grenze, Antwortlänge „lang“, keine Werkzeuge, nur 2 Termine
  expect(sent.length).toBe(1);
  const b = sent[0];
  expect(b.messages.map((m) => m.role)).toEqual(["system", "user"]);
  for (const m of b.messages) expect(m.content.length).toBeLessThanOrEqual(7600);
  expect(b.laenge).toBe("lang");
  expect(b.tools).toBeUndefined();
  expect(b.messages[0].content).toContain("WAHRHEIT VOR WIRKUNG");
  expect(b.messages[1].content).toMatch(/^FAKTEN/);
  const T = termine(b);
  expect(T.length).toBe(2);
  // Ergebnis: genau 2 Entwürfe der eigenen KI für die angefragten Termine, nichts freigegeben oder veröffentlicht
  const s = await state(page);
  const P = s.studio.posts.filter((p) => !p.deleted);
  expect(P.map((p) => p.date).sort()).toEqual([...T].sort());
  expect(P.every((p) => p.source === "eigene-ki" && p.status === "entwurf" && !p.approvedHash)).toBe(true);
  expect(P.find((p) => p.date === T[0]).warnings.join(" ")).toMatch(/15/);
  await page.locator(`[data-a="stOpen"][data-id="${P[0].id}"]`).first().click();
  await expect(page.locator("#sheet")).toContainText("von der eigenen KI geschrieben (Entwurf)");
  expect(g.errors).toEqual([]);
});

test("2.61 Eigene KI: ausgeschaltet oder Fehler → verständliche Meldung, kein Entwurf, bisheriger Weg bleibt", async ({ page }) => {
  const g = await guard(page);
  // a) KI-Gegenstelle ausgeschaltet: kein Aufruf
  let sent = await mitKi(page, { status: 200, contentType: "application/json", body: "{}" });
  await seed(page, { state: brandOk(v2State()), "sync-config": { vid: VID, token: TOK, mk: "x", kv: 1, version: 1, devices: {} }, "ki-config": { on: false, freigaben: {} }, "insta-ki-auto": { aus: true } }); // ab 2.62: hier nur der manuelle Weg – selbstständiges Schreiben (insta-ki-262) aus
  await nav(page, "studio");
  await page.click('button[data-a="stPrompt"]');
  await page.click('#sheet button[data-a="stKi"]');
  await expectToast(page, "nicht eingeschaltet");
  await expectToast(page, "Auftrag kopieren");
  expect(sent.length).toBe(0);
  await expect(page.locator('#sheet button[data-a="stCpPrompt"]')).toBeVisible();
  // b) eingeschaltet, Tageskontingent erschöpft: Meldung, Knopf wieder bedienbar, kein Entwurf
  await page.evaluate(() => kvPut("ki-config", { on: true, freigaben: {} }));
  await page.unroute("**/ki-test/**");
  sent = await mitKi(page, { status: 429, contentType: "application/json", body: JSON.stringify({ error: "budget" }) });
  await page.click('#sheet button[data-a="stKi"]');
  await expectToast(page, "Eigene KI nicht verfügbar");
  await expect(page.locator('#sheet button[data-a="stKi"]')).toBeEnabled();
  await expect(page.locator('#sheet button[data-a="stKi"]')).toHaveText("Mit eigener KI schreiben");
  // c) unbrauchbare Antwort (kein JSON): Meldung, kein Entwurf
  await page.unroute("**/ki-test/**");
  sent = await mitKi(page, { status: 200, contentType: "application/json", body: JSON.stringify({ text: "Gern! Hier sind Ideen ohne Format." }) });
  await page.click('#sheet button[data-a="stKi"]');
  await expectToast(page, "nicht verwendbar");
  expect(sent.length).toBe(1);
  expect((await state(page)).studio.posts.filter((p) => !p.deleted)).toEqual([]);
  // erwartet: der Browser meldet die (gewollte) 429-Antwort der Attrappe als Ladefehler; sonst keine Fehler
  expect(g.errors.filter((e) => !/status of 429/.test(e))).toEqual([]);
});

test("2.61 Eigene KI: Nachrichten bleiben unter der Grenze (älteste bisherige Beiträge zuerst weggelassen), Regeln/Fakten nie gekürzt; Zählung in der Wochenarbeit", async ({ page }) => {
  const g = await guard(page);
  await seed(page, { state: brandOk(v2State()) });
  await nav(page, "studio");
  const r = await page.evaluate(() => {
    const slots = planSlots(sm()).slice(0, 2);
    const viele = Array.from({ length: 60 }, (_, i) => makePost({ date: addDays(today(), -59 + i), pillar: "community", type: "einzelbild", title: "Älterer Beitrag Nummer " + i + " mit einem recht langen Titel zur Prüfung", hook: "Ein langer Einstieg für den Beitrag Nummer " + i + ", der den Auftrag verlängert", slides: [{ template: "frage", title: "x" }], caption: "c" }, "manuell"));
    S.studio.posts.push(...viele);
    const m = instaKiNachrichten(slots);
    const u = m[1].content;
    const out = { laengen: m.map((x) => x.content.length), fakten: u.startsWith("FAKTEN"), termine: u.includes("TERMINE (je ein Beitrag)"), format: u.includes("ANTWORTE NUR MIT DIESEM JSON"), neuester: u.includes("Nummer 59 mit"), aeltester: u.includes("Nummer 20 mit") };
    // zu lange Fakten: kein stilles Kürzen, sondern Abbruch
    S.studio.brand.concept = "x".repeat(9000);
    out.zuLang = instaKiNachrichten(slots);
    // Wochenarbeit: Entwürfe der eigenen KI zählen als „eigene KI“
    S.studio.brand.concept = "";
    S.studio.posts = [makePost({ date: addDays(today(), 2), pillar: "community", type: "einzelbild", title: "E", slides: [{ template: "frage", title: "x" }], caption: "c vivalink.me" }, "eigene-ki")];
    out.vergleich = instaWoche().vergleich.eigen.n;
    return out;
  });
  expect(r.laengen.every((n) => n <= 7600)).toBe(true);
  expect(r).toMatchObject({ fakten: true, termine: true, format: true, neuester: true, aeltester: false, zuLang: null, vergleich: 1 });
  expect(g.errors).toEqual([]);
});
