// 2.66 (Auftrag §8): Arbeitspaket „Meetup-Ort“ – ist die eigene Internetrecherche eingeschaltet, die Zusammenfassung
// freigegeben und die Startregion bestätigt, übernimmt der Hintergrund-Agent die Ortsrecherche selbst: kein
// Kopierauftrag an Claude, „Wer handelt“ zeigt „selbstständig“. Fehlt eine Voraussetzung, bleibt der bisherige Weg.
// Nutzergewinnung deckt die eigene Recherche nicht ab → dort unverändert. Erfundene Region, keine Echtdaten.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

test("Paket Meetup-Ort: eigene Recherche statt Kopierauftrag nur bei allen Voraussetzungen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const altPhase = window.kxPhase;
    const altSel = { ...SELBST };
    const altZf = AUF.zf;
    AUF_WISSEN = null;
    const ort = { g: "meetup", title: "Ort für das Meetup fehlt", action: "" };
    const nutzer = { g: "meetup", title: "Nutzergewinnung in der Startregion", action: "" };
    const lauf = (sel, zf, region) => {
      Object.assign(SELBST, sel);
      AUF.zf = zf;
      window.kxPhase = (T) => ({ ...altPhase(T), region });
      const a = apRecherche(ort);
      const b = apRecherche(nutzer);
      const p = { recherche: a, status: "erledigt", pruef: { bis: today() } };
      const chat = rechercheOderWissen("ort").map((x) => x.k).join(",");
      return { chat, ort: { noetig: a.noetig, selbst: !!a.selbst, auftrag: !!a.auftrag, text: a.text }, nutzer: { noetig: b.noetig, auftrag: !!b.auftrag }, wer: apWer(p).map((w) => w.art + ":" + w.s) };
    };
    const an = { geladen: true, agent: true, rechercheAktiv: true };
    const zfAn = { aktiv: true, an: true };
    const R = {
      alle: lauf(an, zfAn, { ort: "Teststadt" }),
      ohneSchalter: lauf({ ...an, rechercheAktiv: false }, zfAn, { ort: "Teststadt" }),
      ohneFreigabe: lauf(an, { aktiv: true, an: false }, { ort: "Teststadt" }),
      ohneRegion: lauf(an, zfAn, null),
      ohneAgent: lauf({ ...an, agent: false }, zfAn, { ort: "Teststadt" }),
    };
    window.kxPhase = altPhase;
    Object.assign(SELBST, altSel);
    AUF.zf = altZf;
    return R;
  });
  expect(r.alle.ort).toMatchObject({ noetig: false, selbst: true, auftrag: false });
  expect(r.alle.ort.text).toMatch(/Hintergrund-Agent selbst.*kein Auftrag an Claude/);
  expect(r.alle.chat).toBe("hinweis"); // Chat: kein Kopierauftrag (keine „vorlage“)
  expect(r.ohneSchalter.chat).toContain("vorlage");
  expect(r.alle.wer).toContain("autonom:Recherche (eigene Datenrecherche des Agenten)");
  expect(r.alle.wer.some((w) => w.startsWith("vorbereitet:Recherche"))).toBe(false);
  // Nutzergewinnung bleibt unverändert (eigene Recherche deckt Gruppen/Vereine nicht ab)
  expect(r.alle.nutzer).toEqual({ noetig: true, auftrag: true });
  for (const k of ["ohneSchalter", "ohneFreigabe", "ohneRegion", "ohneAgent"]) {
    expect(r[k].ort, k).toMatchObject({ noetig: true, selbst: false, auftrag: true });
    expect(r[k].wer.some((w) => w.startsWith("vorbereitet:Recherche")), k).toBe(true);
  }
  expect(g.errors).toEqual([]);
});
