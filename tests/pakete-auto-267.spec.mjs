// 2.67.0: Kategorie-Freigabe „Arbeitspakete ohne Außenwirkung übernehmen“ (Freigabe des Gründers 31.12.2026).
// Grenzen: standardmäßig aus, höchstens 2 je Woche, höchstens 30 Tage, widerrufbar; nur intern, sicher, umkehrbar
// (keine Außenwirkung, keine Finanzen, keine offene Recherche, keine bereits unwirksame Maßnahme). Vollständige
// Bearbeitung mit Ergebnis, Protokoll je Schritt, Warten mit vorbereiteter Entscheidung. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, open, nav } from "./helpers.mjs";

async function szenario(page) {
  await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const t = (o) => ({ prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: Date.now(), ...o });
    S.tasks.push(
      t({ id: "a-ueber", title: "Testaufgabe überfällig", due: d(-5), prio: "hoch" }),
      t({ id: "a-dec", title: "Teilnahmebeitrag für Testmeetups festlegen", due: d(3), decision: true, why: "Geschäftliche Entscheidung" }),
      t({ id: "a-dec2", title: "Format für das Testmeetup festlegen", due: d(4), decision: true, why: "Geschäftliche Entscheidung" }),
    );
    S.meetup = { date: d(10), place: "", goal: "12", note: "", updatedAt: Date.now() };
    await save();
    FIND_MEMO = null;
    render();
  });
}
const erteilen = (page) => page.evaluate(() => addGrant("kat.pakete", addDays(today(), 30), 20, "woche"));
const lauf = (page) =>
  page.evaluate(async () => {
    const R = await managementLauf({ by: "auto", force: true });
    return {
      erledigt: R.erledigt.filter((x) => x.kat === "kat.pakete").map((x) => ({ t: x.t, ergebnis: x.ergebnis })),
      wartet: R.wartet.map((x) => x.t + " | " + x.d),
      fehler: R.fehler,
    };
  });
const stand = (page) =>
  page.evaluate(() => ({
    massnahmen: S.tasks.filter((x) => x.src === "massnahme" && !x.deleted).map((x) => ({ fid: x.fid, paket: x.paket || null, checkAt: x.measure.checkAt })),
    dec: (S.dec || []).map((d) => d.title || d.titel || d.frage || ""),
    kat: ACTIONS.filter((a) => a.name === "kat.pakete").map((a) => a.by + ":" + a.ok + ":" + !!a.grant),
    schritte: ACTIONS.filter((a) => a.name === "paket.schritt").map((a) => a.detail),
    posts: S.studio.posts.filter((p) => p.status === "freigegeben" || p.status === "veroeffentlicht").length,
  }));

test("Standardmäßig aus: ohne Freigabe bearbeitet der Lauf kein Paket, Stufe 2, nie automatisch", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  const r = await page.evaluate(() => ({ da: !!GRANTABLE["kat.pakete"], lvl: POLICY["kat.pakete"].lvl, live: liveGrants().length, may: mayRun("kat.pakete", "auto"), chat: mayRun("kat.pakete", "chat").ok }));
  expect(r).toMatchObject({ da: true, lvl: 2, live: 0, chat: false });
  expect(r.may.ok).toBe(false);
  const L = await lauf(page);
  expect(L.erledigt).toEqual([]);
  const s = await stand(page);
  expect(s.massnahmen).toEqual([]);
  expect(s.kat).toEqual([]);
  expect(s.schritte).toEqual([]);
  expect(g.errors).toEqual([]);
});

test("Feste Grenzen: höchstens 30 Tage und 2 je Woche – auch eine veränderte Berechtigung kann sie nicht überschreiten", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const zuLang = addGrant("kat.pakete", addDays(today(), 31), 2);
    const ok = addGrant("kat.pakete", addDays(today(), 30), 20, "tag");
    const g = activeGrant("kat.pakete");
    // eine per Synchronisierung manipulierte Berechtigung (50 je Woche, 90 Tage) – grantAllows hält die festen Grenzen ein
    const m = { ...g, id: uid(), max: 50, until: addDays(today(), 90), createdAt: Date.now() };
    S.grants = S.grants.filter((x) => x.id !== g.id).concat([m]);
    const lang = grantAllows("kat.pakete");
    const m2 = { ...m, id: uid(), until: addDays(today(), 20), per: "tag" };
    S.grants = [m2];
    const tag = grantAllows("kat.pakete");
    const m3 = { ...m2, id: uid(), per: "woche" };
    S.grants = [m3];
    ACTIONS.push({ at: Date.now(), name: "kat.pakete", lvl: 2, by: "auto", ok: true, detail: "", grant: m3.id }, { at: Date.now(), name: "kat.pakete", lvl: 2, by: "auto", ok: true, detail: "", grant: m3.id });
    const voll = grantAllows("kat.pakete");
    return { zuLang, ok: ok.ok, max: g.max, per: g.per, lang, tag, voll };
  });
  expect(r.zuLang).toMatchObject({ ok: false, error: expect.stringContaining("30 Tage") });
  expect([r.ok, r.max, r.per]).toEqual([true, 2, "woche"]);
  expect(r.lang).toMatchObject({ ok: false, why: expect.stringContaining("30 Tage") });
  expect(r.tag).toMatchObject({ ok: false, why: expect.stringContaining("pro Woche") });
  expect(r.voll).toMatchObject({ ok: false, why: expect.stringContaining("2 pro Woche") });
});

// ab 2.68 (Auftrag 2.68 §5): selbst bearbeitet wird nur, woraus ein eigenständiges Arbeitsergebnis entsteht. Im Szenario ist
// das genau ein Paket (Meetup-Anmeldungen: Meetup-Vorbereitung aus vorhandenen Daten). Entscheidung ohne Optionen und
// „Gedächtnis fehlt“ (nur die bekannte Empfehlung) warten mit den fehlenden Angaben – ohne die Wochengrenze zu verbrauchen.
test("Mit Freigabe: nur Pakete mit eigenständigem Ergebnis bearbeitet, Ergebnis gespeichert und geprüft, Rest wartet mit vorbereiteter Entscheidung", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  expect((await erteilen(page)).ok).toBe(true);
  const fin0 = await page.evaluate(() => JSON.stringify(S.fin || null));
  const L = await lauf(page);
  expect(L.fehler).toEqual([]);
  expect(L.erledigt).toHaveLength(1);
  for (const e of L.erledigt) expect(e.ergebnis).toMatch(/^geprüft: alles gespeichert, Stufe „(Ergebnis überprüft|vollständig abgeschlossen)“/);
  const s = await stand(page);
  // Maßnahme mit Erfolgskontrolle und gespeichertem, eigenständigem Arbeitsergebnis (nicht nur die Empfehlung)
  expect(s.massnahmen).toHaveLength(1);
  const x = s.massnahmen[0];
  expect(x.fid).toBe("mt-nd");
  expect(x.checkAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(x.paket).toMatchObject({ durch: "auto", q: "ergebnis", stufe: "vorbereitet" });
  expect(x.paket.text).toMatch(/MEETUP-VORBEREITUNG/);
  expect(x.paket.konkret).toBeGreaterThanOrEqual(4);
  expect(x.paket.fehlt).toEqual(expect.arrayContaining(["Ort"]));
  // Protokoll: eine Übernahme mit Berechtigung, übernommen → bearbeitet → fertig; wartende Pakete begründet
  expect(s.kat).toEqual(["auto:true:true"]);
  for (const w of ["übernommen: ", "bearbeitet: ", "fertig: "]) expect(s.schritte.filter((d) => d.startsWith(w))).toHaveLength(1);
  expect(s.schritte.some((d) => /^wartet: Teilnahmebeitrag.*Finanzbezug/.test(d))).toBe(true);
  expect(s.schritte.some((d) => /^wartet: Meetup: Angaben fehlen.*Recherche/.test(d))).toBe(true);
  expect(s.schritte.some((d) => /^wartet: Format für das Testmeetup.*ohne Optionen/.test(d))).toBe(true);
  expect(s.schritte.some((d) => /^wartet: Im Gedächtnis fehlt Wissen.*nur die vorhandene Empfehlung/.test(d))).toBe(true);
  // Entscheidungen gebündelt im Lauf, je mit Optionen
  const W = L.wartet.join("\n");
  expect(W).toMatch(/Teilnahmebeitrag.*Finanzbezug.*Optionen: A\)/);
  expect(W).toMatch(/Angaben fehlen \(Ort\).*Recherche.*Optionen: A\)/);
  expect(W).toMatch(/Format für das Testmeetup.*keine Optionen.*Optionen: A\)/);
  expect(W).toMatch(/Im Gedächtnis fehlt Wissen.*kein eigenständiges Arbeitsergebnis.*Optionen: A\)/);
  // nichts mit Außenwirkung, keine Finanzänderung, Rückgängig-Punkt vorhanden
  expect(s.posts).toBe(0);
  expect(await page.evaluate(() => JSON.stringify(S.fin || null))).toBe(fin0);
  expect(await page.evaluate(async () => !!(await kvGet("pre-import")))).toBe(true);
  // zweiter Lauf: keine zweite Übernahme, keine Dublette
  const L2 = await lauf(page);
  expect(L2.erledigt).toEqual([]);
  const s2 = await stand(page);
  expect(s2.massnahmen.length).toBe(1);
  expect(s2.dec.length).toBe(s.dec.length);
  expect(s2.kat.filter((x) => x === "auto:true:true")).toHaveLength(1);
  expect(g.errors).toEqual([]);
});

test("Wochengrenze im Lauf: bei verbrauchter Grenze wartet auch ein geeignetes Paket, kein Versuch im Protokoll", async ({ page }) => {
  await open(page);
  await szenario(page);
  await erteilen(page);
  const r = await page.evaluate(async () => {
    const g = activeGrant("kat.pakete");
    ACTIONS.push({ at: Date.now(), name: "kat.pakete", lvl: 2, by: "auto", ok: true, detail: "", grant: g.id }, { at: Date.now(), name: "kat.pakete", lvl: 2, by: "auto", ok: true, detail: "", grant: g.id });
    const R = await paketeAuto(S);
    return { fertig: R.fertig.length, wartet: R.wartet.map((x) => x.d).join("\n"), m: S.tasks.filter((x) => x.src === "massnahme").length, versuche: ACTIONS.filter((a) => a.name === "kat.pakete").length };
  });
  expect(r).toMatchObject({ fertig: 0, m: 0, versuche: 2 });
  expect(r.wartet).toMatch(/Wochengrenze der Kategorie-Freigabe erreicht/);
});

test("Widerruf und Not-Aus stoppen die Bearbeitung sofort", async ({ page }) => {
  await open(page);
  await szenario(page);
  await erteilen(page);
  const widerrufen = await page.evaluate(async () => {
    revokeGrant(activeGrant("kat.pakete").id);
    const R = await paketeAuto(S);
    return { fertig: R.fertig.length, m: S.tasks.filter((x) => x.src === "massnahme").length };
  });
  expect(widerrufen).toEqual({ fertig: 0, m: 0 });
  await erteilen(page);
  const notaus = await page.evaluate(async () => {
    AGENT.status = { einstellungen: { notaus: true } };
    const L = await managementLauf({ by: "auto", force: true });
    const R = await paketeAuto(S, { abbruch: laufNotaus });
    return { lauf: L.erledigt.filter((x) => x.kat === "kat.pakete").length, direkt: R.fertig.length, m: S.tasks.filter((x) => x.src === "massnahme").length };
  });
  expect(notaus).toEqual({ lauf: 0, direkt: 0, m: 0 });
});

test("Übernimmt nie: Außenwirkung, bereits unwirksame Maßnahme; Arbeitsergebnis übersteht Speichern und Bereinigung", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const basis = { status: "offen", titel: "Testpaket", fid: "x", empfehlung: { t: "Testmaßnahme", warum: "" }, optionen: [], recherche: { noetig: false } };
    const aussen = apAutoPruefung({ ...basis, aussen: true });
    const unw = apAutoPruefung({ ...basis, empfehlung: { t: "Testmaßnahme", warum: "Achtung: auch diese Maßnahme war schon einmal nicht wirksam – vor dem Übernehmen prüfen" } });
    const fin = apAutoPruefung({ ...basis, optionen: [{ t: "Budget für Werbung erhöhen" }] });
    const gut = apAutoPruefung(basis);
    const sauber = cleanTask({ id: uid(), title: "T", paket: { id: "ap-1", art: "plan", titel: "Umsetzungsplan", text: "x".repeat(5000), am: today(), durch: "auto", boese: "<script>" } });
    const kaputt = cleanTask({ id: uid(), title: "T", paket: "falsch" });
    return { aussen, unw, fin, gut, sauber: sauber.paket, kaputt: "paket" in kaputt };
  });
  expect(r.aussen).toMatchObject({ ok: false, grund: expect.stringContaining("Außenwirkung") });
  expect(r.unw).toMatchObject({ ok: false, grund: expect.stringContaining("nicht wirksam") });
  expect(r.fin).toMatchObject({ ok: false, grund: expect.stringContaining("Finanzbezug") });
  expect(r.gut).toEqual({ ok: true });
  expect(r.sauber.text.length).toBe(4000);
  expect(r.sauber.boese).toBeUndefined();
  expect(r.sauber.durch).toBe("auto");
  expect(r.kaputt).toBe(false);
});

test("Anzeige: Karte mit festen Grenzen, nur 7 oder 30 Tage, Einschalten durch dich setzt höchstens 2 je Woche", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await nav(page, "more");
  await page.click('button[data-a="auto"]');
  const k = page.locator('#auKat details.kat[data-kat="kat.pakete"]');
  await k.locator("summary").click();
  await expect(k).toContainText("Feste Grenze: höchstens 2 pro Woche, höchstens 30 Tage.");
  await expect(k.locator("summary .chip")).toHaveText("aus");
  await expect(k.locator("select option")).toHaveText(["7 Tage", "30 Tage"]);
  const lay = await page.evaluate(() => {
    const sh = document.querySelector("#sheet");
    const b = document.querySelector('#auKat details[data-kat="kat.pakete"] button[data-a="auKat"]').getBoundingClientRect();
    return { over: sh.scrollWidth - sh.clientWidth, h: b.height, right: b.right, vw: innerWidth };
  });
  expect(lay.over).toBeLessThanOrEqual(1);
  expect(lay.h).toBeGreaterThanOrEqual(32);
  expect(lay.right).toBeLessThanOrEqual(lay.vw);
  await k.locator('button[data-a="auKat"]').click();
  await expect(page.locator('#auKat details.kat[data-kat="kat.pakete"] summary .chip')).toContainText("aktiv bis");
  const gr = await page.evaluate(() => {
    const x = activeGrant("kat.pakete");
    return { max: x.max, per: x.per, tage: Math.round((new Date(x.until + "T12:00") - new Date(today() + "T12:00")) / 864e5), log: ACTIONS.filter((a) => a.name === "grant.manage" && a.by === "gruender" && a.ok).length };
  });
  expect(gr).toEqual({ max: 2, per: "woche", tage: 30, log: 1 });
  expect(g.errors).toEqual([]);
});
