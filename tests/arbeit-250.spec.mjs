// 2.50 Geschäftliche Selbstständigkeit (docs/GESCHAEFT-PLAN.md): Wochenbericht mit acht Punkten (P1), Arbeitspakete mit
// gebündelter Freigabe (P2), Recherchebedarf (P3), Marketing-Woche (P4), Entscheidungsvorlagen vor Fristen (P5),
// Wirkung (P6) und Kennzeichnung unvollständiger eigener Recherchen (Agent 1.15.0). Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { open, expectToast } from "./helpers.mjs";

async function laden(page) {
  await open(page);
  await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const t = (o) => ({ prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: Date.now(), ...o });
    S.tasks.push(
      t({ id: "a-ueber", title: "Testaufgabe überfällig", due: d(-5), prio: "hoch" }),
      t({ id: "a-done", title: "Testaufgabe erledigt", done: true, doneAt: Date.now() - 864e5 }),
      t({ id: "a-dec", title: "Teilnahmebeitrag für Testmeetups festlegen", due: d(3), decision: true, why: "Geschäftliche Entscheidung" }),
    );
    S.meetup = { date: d(10), place: "", goal: "12", note: "", updatedAt: Date.now() };
    await save();
    FIND_MEMO = null;
    render();
  });
}

test("P1 Wochenbericht: acht Punkte vorn, bisherige Abschnitte unverändert, selbst Erledigtes nur aus dem Aktionsprotokoll", async ({ page }) => {
  await laden(page);
  const r = await page.evaluate(() => {
    ACTIONS.push({ at: Date.now() - 3600e3, name: "repair.auto", lvl: 1, by: "auto", ok: true, detail: "" });
    ACTIONS.push({ at: Date.now() - 3600e3, name: "lauf.run", lvl: 0, by: "auto", ok: true, detail: "" });
    ACTIONS.push({ at: Date.now() - 3600e3, name: "kat.fristen", lvl: 2, by: "auto", ok: false, detail: "abgelehnt" });
    ACTIONS.push({ at: Date.now() - 20 * 864e5, name: "studio.check", lvl: 1, by: "auto", ok: true, detail: "" });
    const w = weeklyReport();
    return { text: w.text, A: wbAbschnitte() };
  });
  const T = r.text;
  expect(T.split("\n")[0]).toMatch(/^Wochenbericht /);
  const pos = ["ZUSAMMENFASSUNG (8 Punkte", "1. Aktuelle Lage:", "2. Konkrete Probleme:", "3. Fortschritte:", "4. Risiken:", "5. Notwendige Entscheidungen:", "6. Selbstständig erledigt", "7. Sinnvolle nächste Schritte:", "8. Fehlende Informationen:", "WICHTIGE ENTWICKLUNGEN", "ERLEDIGT", "PRIORISIERTE EMPFEHLUNGEN", "OFFEN"].map((k) => T.indexOf(k));
  expect(pos.every((p) => p >= 0)).toBe(true);
  expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  // Inhalt aus echten Daten
  expect(r.A.probleme.join(" ")).toMatch(/überfällig/);
  expect(r.A.probleme.filter((x) => /überfällig/.test(x)).length).toBe(1); // nicht doppelt (Befund und eigene Zählung)
  expect(r.A.fortschritte.join(" ")).toMatch(/Testaufgabe erledigt/);
  expect(r.A.risiken.join(" ")).toMatch(/Teilnahmebeitrag.*ohne Vorlage/);
  expect(r.A.entscheidungen.join(" ")).toMatch(/Teilnahmebeitrag/);
  // nur erfolgreiche eigene Handlungen dieser Woche, ohne Routine
  expect(r.A.selbst.join(" ")).toMatch(/Eindeutige Datenfehler reparieren.*\(1×\)/);
  expect(r.A.selbst.join(" ")).not.toMatch(/Management-Lauf|Fristen und Prioritäten|veraltete Instagram/);
  expect(r.A.naechste.length).toBeGreaterThan(0);
});

test("P2/P5 Arbeitspakete: vollständige Felder, eine Bestätigung übernimmt das Paket mit Rückgängig-Punkt, nie automatisch", async ({ page }) => {
  await laden(page);
  const P = await page.evaluate(() => arbeitspakete());
  expect(P.length).toBeGreaterThan(0);
  for (const p of P) {
    expect(p.ursache.length).toBeGreaterThan(5);
    expect(Array.isArray(p.belege)).toBe(true);
    expect(p.recherche.text.length).toBeGreaterThan(5);
    expect(p.empfehlung.t.length).toBeGreaterThan(3);
    expect(p.empfehlung.warum.length).toBeGreaterThan(3);
    expect(p.entwuerfe.length).toBeGreaterThan(0);
    expect(p.schritte.length).toBeGreaterThan(1);
    expect(p.pruef.text.length).toBeGreaterThan(5);
  }
  // P5: Entscheidung mit Frist in 3 Tagen ohne Vorlage → eigenes Paket mit vorbereiteter Vorlage
  const dec = P.find((p) => p.id === "ap-dec-a-dec");
  expect(dec, "Paket für die Entscheidung mit naher Frist").toBeTruthy();
  expect(dec.vorlage.kriterien.length).toBe(4);
  expect(dec.vorlage.optionen).toEqual([]); // keine erfundenen Optionen
  // nie automatisch: weder ohne Freigabe noch über Kategorie-Freigaben
  const pol = await page.evaluate(() => ({ lvl: POLICY["paket.uebernehmen"].lvl, auto: mayRun("paket.uebernehmen", "auto").ok, grantable: typeof GRANTABLE !== "undefined" && !!GRANTABLE["paket.uebernehmen"] }));
  expect(pol).toEqual({ lvl: 2, auto: false, grantable: false });
  // Oberfläche: Karte auf der Startseite → Fenster → Paket übernehmen
  await expect(page.locator("#pakete")).toBeVisible();
  await page.click('#pakete [data-a="pakete"]');
  const karte = page.locator('#sheet details.ap[data-id="ap-dec-a-dec"]');
  await karte.locator("summary").click();
  for (const k of ["ursache", "recherche", "empfehlung", "entwuerfe", "schritte", "pruef"]) await expect(karte.locator(`[data-ap="${k}"]`)).toBeVisible();
  await karte.locator('button[data-a="paketOk"]').click();
  await expectToast(page, "Übernommen: Entscheidungsvorlage");
  const n = await page.evaluate(() => ({
    dec: S.dec.filter((d) => d.titel === "Entscheidung vorbereiten: Teilnahmebeitrag für Testmeetups festlegen" && d.status === "offen").length,
    log: ACTIONS.filter((a) => a.name === "paket.uebernehmen").map((a) => [a.by, a.ok]),
    rest: arbeitspakete().some((p) => p.id === "ap-dec-a-dec"),
    undo: typeof PREIMP !== "undefined" && !!PREIMP,
  }));
  expect(n).toEqual({ dec: 1, log: [["gruender", true]], rest: false, undo: true });
  // Befund-Paket: Maßnahme mit Erfolgskontrolle, danach „übernommen“ und kein zweites Mal
  const f = await page.evaluate(() => arbeitspakete().find((p) => p.fid && p.status === "offen"));
  if (f) {
    const r1 = await page.evaluate((id) => paketUebernehmen(id), f.id);
    expect(r1.ok).toBe(true);
    expect(r1.teile).toContain("Maßnahme");
    const r2 = await page.evaluate((id) => paketUebernehmen(id), f.id);
    expect(r2.ok).toBe(false);
    const st = await page.evaluate((fid) => ({ m: S.tasks.filter((x) => x.fid === fid && x.src === "massnahme").length, s: (arbeitspakete().find((p) => p.fid === fid) || {}).status }), f.fid);
    expect(st.m).toBe(1);
    expect(st.s === "uebernommen" || st.s === undefined).toBe(true);
  }
});

test("P4/P6 Marketing-Woche und Wirkung; P3 Recherche aus gemeinsamem Wissen inkl. unvollständiger eigener Recherche", async ({ page }) => {
  await laden(page);
  const r = await page.evaluate(() => {
    const d = (n) => addDays(today(), n);
    S.studio.posts.push({ id: "mw1", title: "Testentwurf", status: "entwurf", date: d(2), time: "18:00", demo: false, slides: [], updatedAt: 1 });
    S.studio.posts.push({ id: "mw2", title: "Testfreigabe", status: "freigegeben", date: d(1), time: "18:00", demo: false, slides: [], updatedAt: 1 });
    S.tasks.push({ id: "mw-m", title: "Testmaßnahme", prio: "mittel", area: "Marketing", due: d(3), done: false, src: "massnahme", fid: "x", measure: { finding: "x", metric: null, baseline: null, start: d(-3), checkAt: d(-1), outcome: null }, updatedAt: 1 });
    wissenAktualisieren({ wissen: [{ art: "startregion_markteinfuehrung", region: "Musterstadt", at: Date.now() - 3600e3, auftrag: "abc", quelle: "recherche", zusammenfassung: "Künstliche Zusammenfassung für den Test.", befunde: ["[fakt] Einwohner (künstlich)"], vorschlaege: [], quellen: ["https://www.wikidata.org/wiki/Q1"], unvollstaendig: ["osm", "fremd"] }] });
    const W = wissenFuer("nutzer").ergebnisse[0];
    return { mk: marketingWoche(), w: wirkung(), W, bl: wissenBloecke("nutzer").map((b) => b.t).join(" | "), html: wissenInhalt(W) };
  });
  expect(r.mk.geplant).toBe(2);
  expect(r.mk.schritte.join(" ")).toMatch(/1 Entwurf prüfen/);
  expect(r.mk.schritte.join(" ")).toMatch(/selbst in Instagram veröffentlichen/);
  expect(r.w).toMatchObject({ n: 1, offen: 1, faellig: 1 });
  expect(r.W.unvollstaendig).toEqual(["osm"]); // unbekannte Kennungen verworfen
  expect(r.bl).toMatch(/^Eigene Datenrecherche: Markteinführung/);
  expect(r.bl).toMatch(/Unvollständig: OpenStreetMap .* automatisch nach/);
  expect(r.html).toMatch(/agw-luecke/);
  await page.evaluate(() => arbeitSheet());
  await expect(page.locator("#apMarketing")).toContainText("2 geplant");
  await expect(page.locator("#apWirkung")).toContainText("zur Auswertung fällig");
});
