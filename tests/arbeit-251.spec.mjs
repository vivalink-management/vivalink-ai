// 2.51 Prüfung von P1–P7 auf echten Nutzen: Einordnung im Wochenbericht (Erkenntnisse statt Zähler), Pakete mit
// Vollständigkeit, Führungskreislauf und „wer handelt“, gelernte Vermeidung unwirksamer Maßnahmen, Belege der Wirkung,
// KI-Einschätzung nur über die Freigaben. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";

async function laden(page) {
  await open(page);
  await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const t = (o) => ({ prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: Date.now(), ...o });
    S.tasks.push(
      t({ id: "b-ueber1", title: "Testaufgabe überfällig eins", due: d(-5), prio: "hoch" }),
      t({ id: "b-ueber2", title: "Testaufgabe überfällig zwei", due: d(-2) }),
      t({ id: "b-bald1", title: "Testaufgabe bald eins", due: d(2) }),
      t({ id: "b-bald2", title: "Testaufgabe bald zwei", due: d(4) }),
      t({ id: "b-done", title: "Testaufgabe erledigt", done: true, doneAt: Date.now() - 864e5 }),
    );
    S.meetup = { date: d(10), place: "", goal: "12", note: "", updatedAt: Date.now() };
    await save();
    FIND_MEMO = null;
    render();
  });
}

test("2.51 Wochenbericht: Einordnung mit Tempo-Einschätzung und Paketreife statt nur Zählern", async ({ page }) => {
  await laden(page);
  const A = await page.evaluate(() => wbAbschnitte());
  const E = A.einordnung.join(" | ");
  // 4 fällig/überfällig, 1 erledigt → Rückstand als Einschätzung
  expect(E).toMatch(/In den nächsten 7 Tagen werden 4 Aufgaben fällig \(inkl\. überfälliger\), erledigt wurden zuletzt 1 – bei gleichem Tempo bleiben etwa 3 liegen \(Einschätzung\)/);
  expect(E).toMatch(/von \d+ vorbereitete[nm]? Paket(en)? vollständig/);
  expect(A.lage.some((x) => /^Einordnung: /.test(x))).toBe(true);
  expect(A.einordnung.length).toBeLessThanOrEqual(4);
  const T = await page.evaluate(() => weeklyReport().text);
  expect(T).toMatch(/1\. Aktuelle Lage:[\s\S]*Einordnung: /);
});

test("2.51 Pakete: Vollständigkeit, Führungskreislauf mit nächster Stufe, je Schritt wer handelt – ohne neue Berechtigung", async ({ page }) => {
  await laden(page);
  const P = await page.evaluate(() => arbeitspakete());
  expect(P.length).toBeGreaterThan(0);
  const arten = await page.evaluate(() => Object.keys(AP_WER));
  expect(arten).toEqual(["autonom", "freigabe", "vorbereitet", "gruender", "blockiert"]);
  for (const p of P) {
    expect(p.vollstaendig.bereit.length + p.vollstaendig.fehlt.length).toBeGreaterThan(1);
    expect(p.vollstaendig.komplett).toBe(p.vollstaendig.fehlt.length === 0);
    expect(p.kreislauf.st.Lage).toBe(true);
    expect(p.kreislauf.st.Problem).toBe(true);
    if (p.status === "offen") expect(p.kreislauf.st.Ausführung).toBe(false);
    expect(p.wer.length).toBeGreaterThan(1);
    for (const w of p.wer) expect(arten).toContain(w.art);
    // Übernehmen bleibt beim Gründer, Außenwirkung ebenso
    if (p.status === "offen") expect(p.wer.find((w) => /Paket übernehmen/.test(w.s)).art).toBe("gruender");
    if (p.aussen) expect(p.wer.find((w) => /Außenwirkung/.test(w.s)).art).toBe("gruender");
  }
  // Paketübernahme bleibt ohne Kategorie-Freigabe (keine neue Berechtigung)
  expect(await page.evaluate(() => Object.keys(GRANTABLE))).not.toContain("paket.uebernehmen");
  // Anzeige
  await page.evaluate(() => arbeitSheet());
  const d = page.locator("#apListe details.ap").first();
  await d.locator("summary").click();
  await expect(d.locator('[data-ap="vollstaendig"]')).toContainText("bereit:");
  await expect(d.locator('[data-ap="kreislauf"]')).toContainText("Lage ✓ → Problem ✓");
  await expect(d.locator('[data-ap="wer"]')).toContainText("deine Entscheidung");
});

test("2.51 Lernen: eine als „nicht wirksam“ bewertete Maßnahme wird nicht erneut empfohlen; Übernahme startet die gewählte Option", async ({ page }) => {
  await laden(page);
  const r = await page.evaluate(async () => {
    // Testdaten: ein Befund bekommt eine zweite Option (die übrigen Befunde der Testdaten haben nur eine)
    const fid0 = arbeitspakete().find((p) => p.fid && p.status === "offen").fid;
    const orig = window.enrich;
    window.enrich = (f) => {
      const e = orig(f);
      return e.id === fid0 && e.measures.length === 1 ? { ...e, measures: [...e.measures, { ...e.measures[0], t: "Zweite Testoption für " + e.title.slice(0, 20), prio: e.measures[0].prio - 1 }] } : e;
    };
    FIND_MEMO = null;
    const P0 = arbeitspakete().filter((p) => p.fid === fid0 && p.optionen.length >= 2 && p.status === "offen");
    if (!P0.length) return { leer: true };
    const p0 = P0[0];
    const erste = p0.optionen[0].t;
    // dieselbe Maßnahme war früher nicht wirksam
    S.tasks.push({ id: "alt-m", title: erste, prio: "mittel", area: "Organisation", due: "", after: "", done: true, updatedAt: Date.now(), measure: { finding: "alt", metric: null, baseline: null, start: addDays(today(), -60), checkAt: addDays(today(), -40), outcome: "nicht-wirksam" } });
    FIND_MEMO = null;
    const p1 = arbeitspakete().find((p) => p.id === p0.id);
    const ok = await paketUebernehmen(p1.id);
    const neu = S.tasks.find((x) => x.fid === p0.fid && x.src === "massnahme" && !x.done);
    return { erste, empf: p1.empfehlung, gemieden: p1.gemieden, mIdx: p1.mIdx, ok: ok.ok, neu: neu ? neu.title : null, E: wbEinordnung(S, today(), { F: findings(), offen: [], done: [], W: wirkung(), AP: [] }) };
  });
  expect(r.leer, "kein Paket mit zwei Optionen in den Testdaten").toBeFalsy();
  expect(r.empf.t).not.toBe(r.erste);
  expect(r.gemieden).toContain(r.erste);
  expect(r.empf.warum).toMatch(/schon einmal als nicht wirksam bewertet/);
  expect(r.mIdx).toBeGreaterThan(0);
  expect(r.ok).toBe(true);
  expect(r.neu).toBe(r.empf.t);
  expect(r.E.join(" ")).toMatch(/1 Maßnahme wurde als nicht wirksam bewertet/);
});

test("2.51 Wirkung mit Belegen je Maßnahme; KI-Einschätzung nur mit Freigabe, gekennzeichnet", async ({ page }) => {
  await laden(page);
  const W = await page.evaluate(() => {
    const k = S.metrics[0].key;
    S.metrics[0].entries.push({ id: "e1", date: addDays(today(), -10), value: 5, src: "manuell", updatedAt: Date.now() }, { id: "e2", date: today(), value: 9, src: "manuell", updatedAt: Date.now() });
    S.tasks.push({ id: "m-b", title: "Testmaßnahme mit Kennzahl", prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: Date.now(), measure: { finding: "x", metric: k, baseline: { date: addDays(today(), -10), value: 5 }, start: addDays(today(), -10), checkAt: addDays(today(), 4), outcome: null } });
    return wirkung();
  });
  const b = W.belege.find((x) => x.t === "Testmaßnahme mit Kennzahl");
  expect(b).toMatchObject({ vorher: 5, delta: 4, outcome: null });
  await page.evaluate(() => arbeitSheet());
  await expect(page.locator("#apWirkung .ap-belege")).toContainText("Testmaßnahme mit Kennzahl");
  await expect(page.locator("#apWirkung .ap-belege")).toContainText("(+4) – noch nicht bewertet");
  // KI-Einschätzung: ohne KI-Freigabe kein Aufruf, nur Hinweis
  await page.locator('#apKi [data-a="kiEinschaetzung"]').click();
  await expect(page.locator("#toast")).toContainText("KI-Einstellungen");
  const frage = await page.evaluate(() => KI_EINSCHAETZUNG_FRAGE);
  expect(frage).toMatch(/KI-Einschätzung:/);
  expect(frage).toMatch(/nur was du über die Werkzeuge abrufen darfst/);
  expect(frage).toMatch(/Erfinde keine Zahlen/);
  expect(await page.evaluate(() => S.chats.length)).toBe(0);
});
