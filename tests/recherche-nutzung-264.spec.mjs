// 2.64 (§7): Ergebnisse der eigenen Datenrecherche fließen in Analysen, Entscheidungsvorlagen und Arbeitspakete –
// Wirtschaftslage (Eurostat, EZB) in Finanzansicht, Preis-/Kostenentscheidungen und Finanzpakete. Ohne Ergebnis wird
// nichts vorgetäuscht und kein Kopierauftrag an Claude erzeugt. Nur künstliche Werte (example.invalid).
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

const WL = (at, extra = {}) => ({
  wissen: [{ art: "wirtschaftslage", at, auftrag: "", quelle: "recherche", zusammenfassung: "Wirtschaftslage für die Finanzplanung (künstliche Testwerte): Inflation 9,9 % [Eurostat · belegt]; Einlagezins 9,9 % [EZB · belegt].", befunde: ["[fakt] Inflation (Testwert) 9,9 %"], vorschlaege: [], quellen: ["https://example.invalid/eurostat", "https://example.invalid/ezb"], ...extra }],
  offen: [],
});

test("Finanzansicht: Rahmen aus eigener Datenrecherche nur, wenn vorhanden – gekennzeichnet, Zahlen unverändert", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const vorher = await page.evaluate(() => {
    AUF_WISSEN = null;
    S.fin = [{ id: "f1", art: "stand", betrag: 1000, datum: today(), kat: "Konto", updatedAt: 1, createdAt: 1 }];
    finSheet();
    return { rahmen: !!document.querySelector("#finRahmen"), over: document.querySelector("#finOver").textContent };
  });
  expect(vorher.rahmen).toBe(false);
  await page.evaluate((W) => {
    wissenAktualisieren({ ...W, wissen: W.wissen.map((w) => ({ ...w, at: Date.now() - 864e5 })) });
    finSheet();
  }, WL(0));
  const r = page.locator("#finRahmen");
  await expect(r).toBeVisible();
  await expect(r).toContainText("Wirtschaftslage (Inflation, Leitzins)");
  await r.locator("summary").click();
  await expect(r).toContainText("Eigene Datenrecherche");
  await expect(r).toContainText("verändern deine Zahlen und die Prognose nicht");
  await expect(r).toContainText("Durchschnittswerte");
  await expect(r).not.toContainText("Öffnungszeiten"); // Ortshinweis gehört nicht zur Wirtschaftslage
  expect(await page.locator("#finOver").textContent()).toBe(vorher.over);
  expect(g.errors).toEqual([]);
});

test("Entscheidungsvorlage: Preis-/Kostenfrage nutzt die Wirtschaftslage, Herkunft korrekt; Ortsfrage unverändert", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate((W) => {
    AUF_WISSEN = null;
    const d = { titel: "Ticketpreis für das nächste Meetup anheben?", frage: "" };
    const ohne = { art: decWissenArt(d), q: decQuelle(d), html: decWissenHtml(d) };
    wissenAktualisieren({ wissen: [...W.wissen.map((w) => ({ ...w, at: Date.now() - 864e5 })), { art: "meetup_ort", region: "Musterstadt", at: Date.now() - 864e5, auftrag: "abcd1234", zusammenfassung: "Testdaten", befunde: [], vorschlaege: [], quellen: [] }], offen: [] });
    return {
      ohne,
      art: decWissenArt(d),
      q: decQuelle(d) && decQuelle(d).art,
      html: decWissenHtml(d),
      ort: decWissenHtml({ titel: "Ort für das Meetup am Samstag", frage: "" }),
      keine: decWissenArt({ titel: "Zweites Format starten?", frage: "" }),
    };
  }, WL(0));
  expect(r.ohne).toEqual({ art: "finanz", q: null, html: "" });
  expect(r.art).toBe("finanz");
  expect(r.q).toBe("wirtschaftslage");
  expect(r.html).toContain("Eigene Datenrecherche: Wirtschaftslage");
  expect(r.ort).toContain("Recherche von Claude: Meetup-Ort");
  expect(r.keine).toBe(null);
  expect(g.errors).toEqual([]);
});

test("Arbeitspaket: Finanzbefund nennt vorhandene Wirtschaftslage; ohne Ergebnis kein Claude-Kopierauftrag, ehrlicher Hinweis", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate((W) => {
    AUF_WISSEN = null;
    const f = { g: "fin", title: "Liquidität reicht etwa 2,5 Monate", action: "Ausgaben prüfen" };
    const ohne = apRecherche(f);
    wissenAktualisieren({ ...W, wissen: W.wissen.map((w) => ({ ...w, at: Date.now() - 864e5 })) });
    const mit = apRecherche(f);
    const ort = apRechercheArt({ g: "meetup", title: "Ort fehlt", action: "" });
    return { ohne, mit: { noetig: mit.noetig, art: mit.art, text: mit.text, vorhanden: !!mit.vorhanden }, ort };
  }, WL(0));
  expect(r.ohne.noetig).toBe(false);
  expect(r.ohne.art).toBe("finanz");
  expect(r.ohne.auftrag).toBeUndefined();
  expect(r.ohne.text).toMatch(/liegt nicht vor.*Internetrecherche eingeschaltet/);
  expect(r.mit).toMatchObject({ noetig: false, art: "finanz", vorhanden: true });
  expect(r.mit.text).toMatch(/^Eigene Datenrecherche vom/);
  expect(r.ort).toBe("ort");
  expect(g.errors).toEqual([]);
});

test("Funktionsprüfung Internetrecherche: offen ohne Ergebnis, bestanden mit gekennzeichnetem und genutztem Ergebnis, Fehler bei fehlender Kennzeichnung", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate((W) => {
    const st = (F) => F.gesamt + ":" + F.schritte.map((x) => x.k + "=" + x.status).join(",");
    Object.assign(SELBST, { geladen: true, agent: true, rechercheAktiv: false, fehler: "" });
    AUF_WISSEN = null;
    const aus = st(rechercheFunktionspruefung());
    SELBST.rechercheAktiv = true;
    const leer = st(rechercheFunktionspruefung());
    wissenAktualisieren({ ...W, wissen: W.wissen.map((w) => ({ ...w, at: Date.now() - 864e5, befunde: ["[fakt] Inflation (Testwert) 9,9 % {Eurostat · belegt · Stand 2099-01}"] })) });
    const gut = rechercheFunktionspruefung();
    wissenAktualisieren({ ...W, wissen: W.wissen.map((w) => ({ ...w, at: Date.now() - 864e5, befunde: ["Inflation ohne Kennzeichnung"] })) });
    const schlecht = st(rechercheFunktionspruefung());
    Object.assign(SELBST, { agent: false, fehler: "Hintergrund-Agent nicht erreichbar" });
    const weg = rechercheFunktionspruefung().gesamt;
    return { aus, leer, gut: st(gut), gutText: gut.schritte.map((x) => x.t).join(" | "), schlecht, weg };
  }, WL(0));
  expect(r.aus).toBe("offen:agent=ok,schalter=offen,ergebnis=offen");
  expect(r.leer).toBe("offen:agent=ok,schalter=ok,ergebnis=offen");
  expect(r.gut).toBe("bestanden:agent=ok,schalter=ok,ergebnis=ok,kennzeichnung=ok,aktuell=ok,nutzung=ok");
  expect(r.gutText).toMatch(/Wirtschaftslage \(Inflation, Leitzins\) → Finanzen/);
  expect(r.schlecht).toMatch(/^fehler:.*kennzeichnung=fehler/);
  expect(r.weg).toBe("fehler");
  expect(g.errors).toEqual([]);
});
