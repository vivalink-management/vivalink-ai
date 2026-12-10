// App 2.34: Stripe-Summen und Besucherstatistik aus dem Hintergrund-Agenten (1.5.0). Nur künstliche Daten, Agent als Attrappe.
// Prüft: fachliche Trennung (Umsätze, Gebühren, Erstattungen, Netto, Auszahlungen, Guthaben verfügbar/ausstehend);
// Monatsabschluss-Abgleich ohne automatische Übernahme; einmalige Übernahme nur für abgeschlossene, vollständige, echte
// Monate (Schutz vor Doppelerfassung, auch nach Löschen und erneut); Testmodus nie übernehmbar; Kennzahl „Website-Besucher“
// nur aus vollständigen Wochen; Auffälligkeiten und veraltete Daten gekennzeichnet; Wochenbericht/Monatsrückblick;
// Abrufbegrenzung (höchstens alle 30 Minuten, nur ab Agent 1.5.0); Oberfläche iPhone/iPad.
import { test, expect } from "@playwright/test";
import { open, nav, guard } from "./helpers.mjs";
import { readFileSync } from "node:fs";

/* Künstliche Agent-Antwort relativ zum heutigen Tag im Browser */
const baue = (page, o = {}) =>
  page.evaluate((o) => {
    const t = today(),
      cur = ym(t),
      prev = ymAdd(cur, -1),
      vv = ymAdd(cur, -2);
    const now = Date.now();
    const s = (ein, geb, ers, aus) => ({ eur: { eingaenge: ein, gebuehren: geb, erstattungen: ers, auszahlungen: aus, sonstiges: 0, netto: Math.round((ein - geb - ers) * 100) / 100, anzahl: 7 } });
    const tage = [];
    for (let i = 60; i >= 1; i--) {
      const d = addDays(t, -i);
      if (o.luecke && i === 3) continue;
      tage.push(o.ohneMessung ? { datum: d, besuche: 0, aufrufe: 0, leer: true } : { datum: d, besuche: o.spitze && i === 1 ? 400 : 20 + (i % 3), aufrufe: 50, leer: false });
    }
    const d = {
      version: 1,
      stand: now,
      stripe: o.stripe === false ? null : { eingerichtet: true, test: !!o.test, monate: [{ monat: cur, at: o.altStripe ? now - 30 * 3600e3 : now - 3600e3, final: false, vollstaendig: true, test: !!o.test, summen: s(250, 4.5, 0, 0) }, { monat: prev, at: now - 3600e3, final: true, vollstaendig: o.unvoll ? false : true, test: !!o.test, summen: s(1200, 21.6, 60, 900) }, { monat: vv, at: now - 3600e3, final: true, vollstaendig: true, test: !!o.test, summen: s(1000, 18, 0, 1000) }], guthaben: { at: now - 3600e3, test: !!o.test, verfuegbar: { eur: 310.4 }, ausstehend: { eur: 88.2 } }, letzterAbruf: now - 3600e3, fehler: null, fehlerArt: null, gesperrt: false },
      web: o.web === false ? null : { eingerichtet: true, bis: o.altWeb ? addDays(t, -6) : addDays(t, -1), abgerufen: now, tage: o.altWeb ? tage.filter((x) => x.datum <= addDays(t, -6)) : tage, letzterAbruf: now, fehler: null, fehlerArt: null, gesperrt: false },
    };
    AGD = { d, at: now, error: null };
    S.fin = [];
    return { cur, prev, vv };
  }, o);

test.describe("Stripe und Besucherzahlen (2.34)", () => {
  test("Besucherzahlen ohne einen einzigen Messwert (z. B. falsche Seitenkennung) werden nicht als 0 Besuche gewertet", async ({ page }) => {
    await open(page);
    await baue(page, { ohneMessung: true, stripe: false });
    const r = await page.evaluate(() => {
      const m = S.metrics.find((x) => x.key === "web");
      const vorher = m ? (m.values || []).length : 0;
      const n = webKpiUebernehmen();
      const f = [];
      datenFindings((id, ...a) => f.push({ id, titel: a[3], text: a[4] }));
      return { n, gleich: (m ? (m.values || []).length : 0) === vorher, w: webAuswertung(), f, bericht: datenBerichtZeilen(), monat: datenMonatZeilen(ymAdd(ym(today()), -1)) };
    });
    expect(r.n).toBe(0);
    expect(r.gleich).toBe(true);
    expect(r.w).toMatchObject({ leer: true, ohneMessung: true, ohneMessungTage: 60 });
    expect(r.f.map((x) => x.id)).toContain("dat-web-ohne");
    expect(r.f.find((x) => x.id === "dat-web-ohne").text).toMatch(/nicht als 0 Besuche/);
    expect(r.bericht.join("\n")).toMatch(/keine Messwerte – Einrichtung prüfen/);
    expect(r.bericht.join("\n")).not.toMatch(/0 Besuche in 7 Tagen/);
    expect(r.monat.join("\n")).not.toMatch(/Webseite im/);
    await page.evaluate(() => datenSheet());
    await expect(page.locator("#datWeb")).toContainText("keine Aussage „0 Besuche“");
    await guard(page);
  });

  test("Stripe vor der Aktivierung: Schlüssel hinterlegt → Hinweis auf Berechtigungsprüfung bzw. bestandene Prüfung, keine Zahlen, keine Übernahme", async ({ page }) => {
    await open(page);
    await baue(page, { web: false });
    const setz = (pr) =>
      page.evaluate((pr) => {
        AGD.d.stripe = { eingerichtet: true, aktiv: false, pruefung: pr, test: false, monate: [], guthaben: null, letzterAbruf: null, fehler: null, fehlerArt: null, gesperrt: false };
        datenSheet();
      }, pr);
    await setz(null);
    await expect(page.locator("#stripeHinweis")).toContainText("Berechtigungsprüfung folgt");
    await setz({ at: Date.now(), ok: true, test: false, fehler: null });
    await expect(page.locator("#stripeHinweis")).toContainText("geprüft: Leserecht vorhanden");
    await expect(page.locator("#stripeHinweis")).toContainText("erst nach der Aktivierung");
    await expect(page.locator('[data-a="datStripeImport"]')).toHaveCount(0);
    const r = await page.evaluate(() => ({ ana: stripeAnalyse(ym(today())).length, bericht: datenBerichtZeilen().join("\n") }));
    expect(r.ana).toBe(0);
    expect(r.bericht).not.toMatch(/Stripe .* bisher: Umsätze/);
    // ab 2.34.1: aktiviert, erster Abruf steht noch aus → eigener Hinweis statt „keine Daten“, weiterhin keine Übernahme
    await page.evaluate(() => {
      AGD.d.stripe = { eingerichtet: true, aktiv: true, pruefung: null, test: false, monate: [], guthaben: null, letzterAbruf: null, fehler: null, fehlerArt: null, gesperrt: false };
      datenSheet();
    });
    await expect(page.locator("#stripeHinweis")).toContainText("Abruf aktiviert");
    await expect(page.locator("#stripeHinweis")).toContainText("nur auf deinen Knopfdruck");
    await expect(page.locator('[data-a="datStripeImport"]')).toHaveCount(0);
    // aktiviert mit Störung → Störung hat Vorrang
    await page.evaluate(() => {
      AGD.d.stripe = { eingerichtet: true, aktiv: true, pruefung: null, test: false, monate: [], guthaben: null, letzterAbruf: null, fehler: "Stripe nicht erreichbar", fehlerArt: "voruebergehend", gesperrt: false };
      datenSheet();
    });
    await expect(page.locator("#stripeHinweis")).toContainText("Letzter Abruf gestört");
    await guard(page);
  });

  test("Stripe (ab 2.36): vollständig abgerufen ohne Buchungen = bestätigt 0 €; noch nicht abgerufen oder außerhalb des Zeitraums ≠ 0 €", async ({ page }) => {
    await open(page);
    const m = await baue(page, { web: false });
    // aktueller Monat: Abruf erfolgreich, Stripe meldet keine einzige Buchung (summen leer)
    const r = await page.evaluate((m) => {
      AGD.d.stripe.monate[0] = { monat: m.cur, at: Date.now() - 3600e3, final: false, vollstaendig: true, test: false, summen: {} };
      const leer = stripeMonatInfo(m.cur);
      const html = stripeMabHtml(m.cur);
      // abgeschlossener Monat ohne Buchungen: keine Übernahme, Checkliste ok
      AGD.d.stripe.monate[1] = { monat: m.prev, at: Date.now() - 3600e3, final: true, vollstaendig: true, test: false, summen: {} };
      const imp = stripeImportPruefung(m.prev);
      const chk = stripeCheck(m.prev);
      const ana = stripeAnalyse(m.prev).map((x) => x.text).join(" ");
      // Monat vor dem ältesten abgefragten Monat und ein nie abgerufener Monat innerhalb des Zeitraums
      const alt = stripeMabHtml(ymAdd(m.vv, -3));
      AGD.d.stripe.monate.splice(1, 1);
      const fehlt = stripeMonatInfo(m.prev);
      const fehltHtml = stripeMabHtml(m.prev);
      return { leer: leer.leer, eur: leer.eur.eingaenge, html, imp, chk, ana, alt, fehlt: { leer: fehlt.leer, eur: fehlt.eur }, fehltHtml };
    }, m);
    expect(r.leer).toBe(true);
    expect(r.eur).toBe(0);
    expect(r.html).toContain("Keine Buchungen");
    expect(r.html).toMatch(/Die Stripe-Daten für [A-Za-zä]+( \d{4})? wurden vollständig abgerufen/); // ab 2.36.1 verständlicher Satz
    expect(r.html).not.toContain("keine Stripe-Daten");
    expect(r.imp).toEqual({ ok: false, why: "Keine Buchungen in diesem Monat – nichts zu übernehmen" });
    expect(r.chk.ok).toBe(true);
    expect(r.ana).toContain("keine Buchungen");
    expect(r.alt).toContain("außerhalb des abgefragten Zeitraums");
    expect(r.fehlt).toEqual({ leer: false, eur: null });
    expect(r.fehltHtml).toContain("noch nichts abgerufen");
    expect(r.fehltHtml).toContain("auch nicht 0 €");
    // unvollständiger Abruf ohne Summen ist KEIN bestätigter Nullwert
    const u = await page.evaluate((m) => {
      AGD.d.stripe.monate[0] = { monat: m.cur, at: Date.now(), final: false, vollstaendig: false, test: false, summen: {} };
      return { leer: stripeMonatInfo(m.cur).leer, eur: stripeMonatInfo(m.cur).eur };
    }, m);
    expect(u).toEqual({ leer: false, eur: null });
    await guard(page);
  });

  test("Stripe: Monatsabschluss zeigt getrennte Größen und Vergleich, übernimmt nichts automatisch; Analyse mit Gebührenquote und Vormonat", async ({ page }) => {
    await open(page);
    const m = await baue(page);
    const r = await page.evaluate((m) => {
      const mc = monthClose(S, m.prev);
      return { erg: mc.cur, chk: mc.check.find((c) => c.k === "stripe"), ana: finAnalyse().filter((x) => /^stripe/.test(x.k)).map((x) => x.text), fin: S.fin.length, text: monthCloseText(mc) };
    }, m);
    expect(r.fin).toBe(0);
    expect(r.erg.ein).toBe(0); // Stripe fließt nicht automatisch in die Summen
    expect(r.chk).toMatchObject({ ok: false });
    expect(r.chk.t).toMatch(/Stripe-Umsätze 1\.200,00 € mit erfassten Einnahmen \(0,00 €\) abgleichen/);
    expect(r.ana[0]).toMatch(/Umsätze 1\.200,00 €, Gebühren 21,60 € \(1,8 %\), Erstattungen 60,00 €, netto 1\.118,40 €/);
    expect(r.ana[1]).toMatch(/netto gegenüber Vormonat: 1\.118,40 € zu 982,00 € \(\+14 %\)/);
    expect(r.text).toMatch(/STRIPE \(nur lesend, Summen\)/);
    await page.evaluate((m) => mabSheet(m.prev), m);
    const box = page.locator("#mabStripe");
    await expect(box).toContainText("Umsätze (brutto)");
    await expect(box).toContainText("Auszahlungen aufs Bankkonto");
    await expect(box).toContainText("Umbuchung, kein zusätzlicher Ertrag");
    await expect(box).toContainText("Guthaben verfügbar");
    await expect(box).toContainText("310,40 €");
    await expect(box).toContainText("Guthaben ausstehend");
    await expect(box).toContainText("88,20 €");
    await expect(box).toContainText("fließen nicht automatisch");
    await expect(box.locator('button[data-a="datStripeImport"]')).toBeVisible();
  });

  test("Stripe-Übernahme: einmalig, feste Kennungen; zweite Übernahme, Doppelklick und Übernahme nach Löschen erzeugen keine Dubletten", async ({ page }) => {
    await open(page);
    const m = await baue(page);
    await page.evaluate((m) => mabSheet(m.prev), m);
    await page.click('#mabStripe button[data-a="datStripeImport"]');
    await expect(page.locator("#stripeImportStatus")).toContainText("Bereits übernommen");
    const r = await page.evaluate(async (m) => {
      const a = finLive().map((x) => [x.id, x.art, x.betrag, x.kat, x.quelle]);
      await datenAction("datStripeImport", m.prev); // erneut (z. B. zweites Gerät, Doppelklick)
      const b = finLive().length;
      const mc = monthClose(S, m.prev);
      // gelöscht und erneut übernommen → ersetzt, nicht verdoppelt
      for (const x of S.fin) x.deleted = true;
      await datenAction("datStripeImport", m.prev);
      return { a, b, chk: mc.check.find((c) => c.k === "stripe"), ein: mc.cur.ein, total: S.fin.length, live: finLive().length };
    }, m);
    expect(r.a).toEqual([
      ["fi-stripe-" + m.prev + "-ein", "einnahme", 1200, "Sonstige Einnahmen", "stripe"],
      ["fi-stripe-" + m.prev + "-geb", "ausgabe", 21.6, "Zahlungsgebühren", "stripe"],
      ["fi-stripe-" + m.prev + "-ers", "ausgabe", 60, "Sonstige Ausgaben", "stripe"],
    ]);
    expect(r.b).toBe(3);
    expect(r.chk.ok).toBe(true);
    expect(r.ein).toBe(1200);
    expect(r.total).toBe(3);
    expect(r.live).toBe(3);
  });

  test("Stripe: Testmodus, laufender Monat und unvollständige Daten sind nie übernehmbar; Testdaten nicht in Analyse und Bericht", async ({ page }) => {
    await open(page);
    let m = await baue(page, { test: true });
    let r = await page.evaluate((m) => ({ p: stripeImportPruefung(m.prev), ana: stripeAnalyse(m.prev), ber: datenBerichtZeilen().join("\n"), chk: monthClose(S, m.prev).check.some((c) => c.k === "stripe") }), m);
    expect(r.p).toMatchObject({ ok: false, why: expect.stringMatching(/Testmodus/) });
    expect(r.ana).toEqual([]);
    expect(r.ber).toMatch(/Stripe: Testmodus \(keine echten Umsätze\)/);
    expect(r.chk).toBe(false);
    await page.evaluate((m) => mabSheet(m.prev), m);
    await expect(page.locator("#stripeTest")).toBeVisible();
    await expect(page.locator('#mabStripe button[data-a="datStripeImport"]')).toHaveCount(0);
    m = await baue(page);
    expect(await page.evaluate((m) => stripeImportPruefung(m.cur).why, m)).toMatch(/nicht abgeschlossen/);
    m = await baue(page, { unvoll: true });
    expect(await page.evaluate((m) => stripeImportPruefung(m.prev).why, m)).toMatch(/unvollständig/);
    const hand = await page.evaluate(async (m) => {
      S.fin = [cleanFin({ id: "fi-hand", art: "einnahme", betrag: 1140, datum: m.prev + "-20", kat: "Meetup-Tickets", text: "", quelle: "manuell" })];
      return { c: stripeCheck(m.prev), erf: einnahmenErfasst(m.prev) };
    }, await baue(page));
    expect(hand.erf).toBe(1140);
    expect(hand.c).toMatchObject({ ok: true, t: expect.stringMatching(/abgedeckt/) });
  });

  test("Besucher: Tag, 7 und 30 Tage mit Vergleich; Kennzahl nur aus vollständigen Wochen; Lücke → unvollständig; Auffälligkeit ohne erfundene Ursache", async ({ page }) => {
    await open(page);
    await baue(page, { luecke: true, spitze: true });
    const r = await page.evaluate(() => {
      const w = webAuswertung();
      const m = S.metrics.find((x) => x.key === "web");
      const vorher = m.entries.length;
      const n = webKpiUebernehmen();
      const e = m.entries.filter((x) => x.src === "cloudflare-web-analytics");
      return { w: { tag: w.tag.besuche, woche: w.woche, anom: w.anomalien.map(webAnomalieText) }, n, vorher, e: e.map((x) => [x.date, x.value, x.status]), wochenOk: e.every((x) => new Date(x.date + "T12:00:00Z").getUTCDay() === 1), luecke: addDays(today(), -3), verif: e.every(verified), zweimal: webKpiUebernehmen() };
    });
    expect(r.w.tag).toBe(400);
    expect(r.w.woche.unvollstaendig).toBe(true);
    expect(r.w.woche.tage).toBe(6);
    expect(r.w.anom.join(" ")).toMatch(/Ungewöhnlich viele Besuche am .*: 400/);
    expect(r.n).toBeGreaterThan(5);
    expect(r.wochenOk).toBe(true);
    expect(r.verif).toBe(true);
    expect(r.zweimal).toBe(0); // unverändert → keine neuen Einträge
    // Woche mit der Lücke fehlt in der Kennzahl
    const mo = await page.evaluate((l) => addDays(l, -((new Date(l + "T12:00:00Z").getUTCDay() + 6) % 7)), r.luecke);
    expect(r.e.some(([d]) => d === mo)).toBe(false);
    await page.evaluate(() => datenSheet());
    await expect(page.locator("#datWeb")).toContainText("unvollständig: 6/7 Tage");
    await expect(page.locator("#datWeb .webanom")).toContainText("Ursache unbekannt");
  });

  test("Veraltete Daten: Befunde für Stripe und Webseite; Wochenbericht und Monatsrückblick enthalten die Daten", async ({ page }) => {
    await open(page);
    const m = await baue(page, { altStripe: true, altWeb: true });
    const r = await page.evaluate((m) => {
      const F = [];
      datenFindings((id, g, sev, kind, title) => F.push([id, title]));
      return { F, wb: weeklyReport().text, mr: monthReview(m.prev).daten };
    }, m);
    expect(r.F.map((x) => x[0])).toEqual(expect.arrayContaining(["dat-stripe-alt", "dat-web-alt"]));
    expect(r.wb).toMatch(/WEBSEITE UND STRIPE \(automatisch, nur lesend\)/);
    expect(r.wb).toMatch(/Stand veraltet/);
    expect(r.mr.join("\n")).toMatch(/Stripe im .*Umsätze 1\.200,00 €/);
    expect(r.mr.join("\n")).toMatch(/Webseite im .* Besuche an \d+ Tagen/);
  });

  test("Ohne Einrichtung: keine Abschnitte, keine Befunde, keine Abrufe; Agent älter als 1.5.0 wird nicht nach Daten gefragt", async ({ page }) => {
    await open(page);
    const r = await page.evaluate(async () => {
      AGD = { d: null, at: 0, error: null };
      const F = [];
      datenFindings((...a) => F.push(a));
      const calls = [];
      const alt = window.agentCall;
      window.agentCall = async (w) => (calls.push(w), { stripe: null, web: null });
      AGENT.status = { version: "1.4.0" };
      const urlAlt = window.VL_AGENT_URL;
      window.VL_AGENT_URL = "https://agent.example.invalid";
      await agentDatenLaden(true);
      const c1 = calls.length;
      AGENT.status = { version: "1.5.0" };
      await agentDatenLaden();
      await agentDatenLaden(); // innerhalb von 30 Minuten: kein zweiter Abruf
      const c2 = calls.length;
      await agentDatenLaden(false, Date.now() + 31 * 60e3);
      const c3 = calls.length;
      window.agentCall = alt;
      window.VL_AGENT_URL = urlAlt;
      AGENT.status = null;
      return { F: F.length, mab: stripeMabHtml(ym(today())), c1, c2, c3, ber: datenBerichtZeilen() };
    });
    expect(r.F).toBe(0);
    expect(r.mab).toBe("");
    expect(r.c1).toBe(0);
    expect(r.c2).toBe(1);
    expect(r.c3).toBe(2);
    expect(r.ber).toEqual([]);
  });

  test("Oberfläche: „Mehr › Stripe und Besucherzahlen“ und Monatsabschluss mit Stripe ohne Überlauf; Inhalte nur als Text", async ({ page }) => {
    const g = await guard(page);
    await open(page);
    await baue(page, { spitze: true });
    await page.evaluate(() => {
      AGD.d.stripe.fehler = '<img src=x onerror="window.__x=1">';
      AGD.d.stripe.monate[0].summen.usd = { eingaenge: 1, gebuehren: 0, erstattungen: 0, auszahlungen: 0, sonstiges: 0, netto: 1, anzahl: 1 };
    });
    await nav(page, "more");
    await page.click('button[data-a="dat"]');
    await expect(page.locator("#datWeb")).toBeVisible();
    await expect(page.locator("#mabStripe")).toContainText("Weitere Währungen");
    const breit = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(breit).toBeLessThanOrEqual(0);
    await page.click('#sheet button[data-a="mab"]');
    await expect(page.locator("#mabStripe")).toBeVisible();
    expect(await page.evaluate(() => window.__x)).toBeUndefined();
    expect(g.errors).toEqual([]);
  });

  test("Rückkehr auf 2.29.2: übernommene Stripe-Posten bleiben mit Kennung und Betrag erhalten (Quelle dort „manuell“); keine neue Datenversion", async ({ page }) => {
    await open(page);
    const alt = readFileSync("tests/fixtures/legacy-v2292/js/finance.js.txt", "utf8");
    const quelle = alt.slice(alt.indexOf("function cleanFin("), alt.indexOf("const finLive"));
    const m = await baue(page);
    await page.evaluate("window.__altClean = (function () {" + quelle + "; return cleanFin; })()"); // Code von 2.29.2 (über die Testschnittstelle, nicht über eval in der App)
    const r = await page.evaluate(
      async ([m]) => {
        await datenAction("datStripeImport", m.prev);
        const altClean = window.__altClean;
        const zurueck = S.fin.map((x) => altClean(JSON.parse(JSON.stringify(x))));
        const wieder = zurueck.map((x) => cleanFin(x));
        return { zurueck: zurueck.map((x) => [x.id, x.betrag, x.quelle]), schutz: (() => { const keep = S.fin; S.fin = wieder; const p = stripeImportPruefung(m.prev); S.fin = keep; return p; })(), schema: SCHEMA };
      },
      [m],
    );
    expect(r.zurueck).toEqual([
      ["fi-stripe-" + m.prev + "-ein", 1200, "manuell"],
      ["fi-stripe-" + m.prev + "-geb", 21.6, "manuell"],
      ["fi-stripe-" + m.prev + "-ers", 60, "manuell"],
    ]);
    expect(r.schutz).toMatchObject({ ok: false, why: "Bereits übernommen" }); // Doppelerfassungsschutz hängt an der Kennung, nicht an der Quelle
    expect(r.schema).toBe(8);
  });
});
