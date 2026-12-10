// Finanzen (ab 2.21, Datenversion 6): Einnahmen, Ausgaben, laufende Kosten, Kontostand, Liquidität, Wirtschaftlichkeit,
// Prognose, CSV-Kontoauszug – nur auf dem Gerät. Prüft Rechenwege mit festen Daten, Oberfläche (iPhone/iPad), Schutz
// (keine Zahlungen, kein Bankzugang, keine Anfragen nach außen, Texte nur als Text), Synchronisierung/Backup und dass die
// KI nur Summen erhält. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";
import { SCHEMA } from "./version.mjs";

const T = "2026-06-15";
const rec = (o) => ({ id: "fi-" + Math.random().toString(36).slice(2, 10), plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
function finState() {
  const s = v2State();
  s.fin = [
    rec({ id: "fi-stand", art: "stand", betrag: 3000, datum: "2026-05-31", kat: "Geschäftskonto" }),
    rec({ id: "fi-sw", art: "ausgabe", betrag: 60, datum: "2026-01-05", kat: "Software und IT", rhythmus: "monat" }),
    rec({ id: "fi-vers", art: "ausgabe", betrag: 360, datum: "2026-02-10", kat: "Versicherung", rhythmus: "jahr" }),
    rec({ id: "fi-raum", art: "ausgabe", betrag: 400, datum: "2026-03-20", kat: "Location und Raummiete" }),
    rec({ id: "fi-raum2", art: "ausgabe", betrag: 400, datum: "2026-04-20", kat: "Location und Raummiete" }),
    rec({ id: "fi-raum3", art: "ausgabe", betrag: 1500, datum: "2026-05-20", kat: "Location und Raummiete", text: "Saal Sommerfest" }),
    rec({ id: "fi-t1", art: "einnahme", betrag: 300, datum: "2026-03-21", kat: "Meetup-Tickets" }),
    rec({ id: "fi-t2", art: "einnahme", betrag: 350, datum: "2026-04-21", kat: "Meetup-Tickets" }),
    rec({ id: "fi-t3", art: "einnahme", betrag: 500, datum: "2026-05-21", kat: "Meetup-Tickets", text: "Vertraulicher Partner Müller" }),
    rec({ id: "fi-juni", art: "ausgabe", betrag: 100, datum: "2026-06-03", kat: "Marketing" }),
    rec({ id: "fi-plan", art: "ausgabe", betrag: 2000, datum: "2026-08-10", kat: "Location und Raummiete", plan: true, text: "Herbst-Location Anzahlung" }),
    rec({ id: "fi-alt", art: "ausgabe", betrag: 999, datum: "2026-04-01", kat: "Marketing", deleted: true }),
  ];
  return s;
}
const load = (page, s) => page.evaluate(async (s) => ((S = s), migrate(), await save(), render()), s);

test("Rechenwege: laufende Kosten, Kontostand, Wirtschaftlichkeit, Prognose, Reichweite, Befunde", async ({ page }) => {
  await open(page);
  await load(page, finState());
  const c = await page.evaluate((t) => finCalc(S, t), T);
  // laufende Kosten: 60 monatlich + 360 jährlich (= 30) = 90 je Monat
  expect(c.fixAus).toBe(90);
  // Kontostand: 3000 am 31.05. + Juni: −100 Marketing −60 Software (05.06.) = 2840 (gelöschte Einträge zählen nie)
  expect(c.stand).toBe(2840);
  // abgeschlossene Monate März–Mai: Einnahmen Ø (300+350+500)/3, Ausgaben Ø (460+460+1560)/3
  expect(c.ein3).toBeCloseTo(383.33, 1);
  expect(c.aus3).toBeCloseTo(826.67, 1);
  expect(c.kostendeckung).toBe(46);
  // Mai deutlich höher als der Schnitt (Sprung erkannt)
  // Mai (1.560 €) gegen Februar–April (Ø 446,67 €): Sprung erkannt
  expect(c.sprung).toMatchObject({ m: "2026-05", aus: 1560 });
  expect(c.sprung.avg).toBeCloseTo(446.67, 1);
  // Prognose: Software monatlich, geplante Anzahlung im August; erwartet zusätzlich variable Posten (Ø −383,33)
  expect(c.prog.map((p) => p.m)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
  expect(c.prog[0].konservativ).toBe(2840); // Software für Juni ist schon gebucht (05.06.)
  expect(c.prog[1].konservativ).toBe(2780);
  expect(c.prog[2].konservativ).toBe(720); // − 60 − 2000 (geplant)
  expect(c.negativ.m).toBe("2026-08");
  expect(c.reichweite).toBeGreaterThan(5);
  expect(c.reichweite).toBeLessThan(7);
  const F = await page.evaluate((t) => {
    const out = [];
    finFindings((id, g, sev, kind, title) => out.push({ id, sev, kind, title }), S, t);
    return out;
  }, T);
  expect(F.find((f) => f.id === "fin-neg")).toMatchObject({ sev: 3, kind: "einschaetzung" });
  expect(F.find((f) => f.id === "fin-neg").title).toContain("Aug");
  expect(F.find((f) => f.id === "fin-sprung")).toMatchObject({ sev: 2 });
});

test("Ohne Kontostand: Hinweis statt erfundener Liquidität; ohne Finanzdaten keine Befunde", async ({ page }) => {
  await open(page);
  const s = finState();
  s.fin = s.fin.filter((r) => r.art !== "stand");
  await load(page, s);
  const r = await page.evaluate((t) => {
    const c = finCalc(S, t);
    const F = [];
    finFindings((id) => F.push(id), S, t);
    const T2 = { metrics: [], fin: [] };
    const F2 = [];
    finFindings((id) => F2.push(id), T2, t);
    return { stand: c.stand, reich: c.reichweite, prog: c.prog[0].erwartet, F, F2, sum: finSummary(S, t) };
  }, T);
  expect(r.stand).toBeNull();
  expect(r.reich).toBeNull();
  expect(r.prog).toBeNull();
  expect(r.F).toContain("fin-stand");
  expect(r.F2).toEqual([]);
  expect(r.sum).toContain("Kontostand: nicht eingetragen");
});

test("KI erhält nur Summen – keine Buchungstexte, keine einzelnen Posten", async ({ page }) => {
  await open(page);
  await load(page, finState());
  const sum = await page.evaluate((t) => finSummary(S, t), T);
  expect(sum).toContain("Laufende Kosten: 90,00 €");
  expect(sum).toContain("Kontostand (geschätzt");
  expect(sum).toContain("Prognose (Einschätzung)");
  expect(sum).not.toContain("Müller");
  expect(sum).not.toContain("Sommerfest");
  expect(sum).not.toContain("Anzahlung");
});

test("Oberfläche: Kontostand und laufende Kosten erfassen, ändern, löschen; Übersicht ohne Überlauf; keine Anfragen nach außen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="fin"]');
  await expect(page.locator("#finEmpty")).toBeVisible();
  await expect(page.locator("#sheet")).toContainText("Keine Bankverbindung, keine Zahlungen");
  // Kontostand
  await page.click('button[data-a="finNew"][data-v="stand"]');
  await page.fill("#finBetrag", "1.250,50");
  await page.click('button[data-a="finSave"]');
  await expect(page.locator("#finOver")).toContainText("1.250,50 €");
  // laufende Kosten (monatlich), Text mit Schadcode bleibt Text
  await page.click('button[data-a="finNew"][data-v="ausgabe"]');
  await page.fill("#finBetrag", "49,90");
  await page.selectOption("#finKat", "Software und IT");
  await page.selectOption("#finRhy", "monat");
  await page.fill("#finText", '<img src=x onerror="window.__x=1"> DE89 3704 0044 0532 0130 00');
  await page.click('button[data-a="finSave"]');
  await expect(page.locator("#finOver")).toContainText("49,90 €");
  await expect(page.locator(".finitem").first()).toContainText("<img src=x");
  await expect(page.locator("#sheet")).toContainText("[IBAN entfernt]");
  expect(await page.evaluate(() => window.__x)).toBeUndefined();
  // ungültiger Betrag
  await page.click('button[data-a="finNew"][data-v="einnahme"]');
  await page.fill("#finBetrag", "abc");
  await page.click('button[data-a="finSave"]');
  await expect(page.locator("#toast")).toContainText("gültigen Betrag");
  await page.click('button[data-a="finBack"]');
  // ändern
  await page.locator('.finitem:has-text("Software") button[data-a="finEdit"]').click();
  await page.fill("#finBetrag", "59");
  await page.click('button[data-a="finSave"]');
  await expect(page.locator("#finOver")).toContainText("59,00 €");
  // löschen
  await page.locator('.finitem:has-text("Software") button[data-a="finEdit"]').click();
  await page.click('button[data-a="finDel"]');
  await expect(page.locator(".finitem")).toHaveCount(1);
  const st = await page.evaluate(() => ({ n: S.fin.length, del: S.fin.filter((r) => r.deleted).length, v: S.v, acts: ACTIONS.filter((a) => a.name === "fin.edit").length }));
  expect(st).toEqual({ n: 2, del: 1, v: SCHEMA, acts: 4 }); // aktuelle Datenversion (ab 2.31: 7)
  // kein waagerechter Überlauf
  const over = await page.evaluate(() => [...document.querySelectorAll("#sheet *")].some((e) => e.getBoundingClientRect().right > window.innerWidth + 1));
  expect(over).toBe(false);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test("Übersicht mit Daten: Prognose, Wirtschaftlichkeit, Monate, Startseiten-Befund", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.clock.setFixedTime(new Date(T + "T10:00:00"));
  await page.reload();
  await page.waitForFunction(() => typeof S !== "undefined" && S && Array.isArray(S.tasks));
  await load(page, finState());
  expect(await page.evaluate(() => findings().some((f) => f.id === "fin-neg"))).toBe(true);
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="fin"]');
  await expect(page.locator("#finProg")).toContainText("vorsichtig");
  await expect(page.locator("#finProg .neg").first()).toBeVisible();
  await expect(page.locator("#finWirt")).toContainText("Kostendeckung");
  await expect(page.locator("#finMonths .finrow")).toHaveCount(12); // 2.38: Überschrift „Letzte 12 Monate“ zeigt wirklich 12 Monate
  await expect(page.locator(".finitem")).toHaveCount(11); // gelöschter Eintrag nicht sichtbar
  const over = await page.evaluate(() => [...document.querySelectorAll("#sheet *")].some((e) => e.getBoundingClientRect().right > window.innerWidth + 1));
  expect(over).toBe(false);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

const CSV = [
  "Kontoinhaber;Testfirma",
  "",
  "Buchungstag;Valuta;Auftraggeber/Empfänger;Verwendungszweck;Betrag",
  '03.06.2026;03.06.2026;Café Beispiel;"Raummiete Juni; Meetup";-120,00',
  "05.06.2026;05.06.2026;Stripe Payments;Auszahlung Tickets DE89370400440532013000;245,50",
  "07.06.2026;07.06.2026;Cloudflare;Domain;-12,99",
  "kaputt;;;;",
  "08.06.2026;08.06.2026;Unbekannt;Rückbuchung;1.234,00",
].join("\n");

test("CSV-Kontoauszug: nur auf dem Gerät, Kategorien vorgeschlagen, IBAN entfernt, Dubletten übersprungen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="fin"]');
  await page.click('button[data-a="finCsv"]');
  await page.fill("#finCsvText", CSV);
  await page.click('button[data-a="finCsvCheck"]');
  await expect(page.locator("#finCsvRes")).toContainText("4 neue Buchungen");
  await expect(page.locator("#finCsvRes")).toContainText("1 Zeilen ohne Datum/Betrag");
  await page.click('button[data-a="finCsvDo"]');
  await expect(page.locator("#toast")).toContainText("4 Buchungen übernommen");
  const rows = await page.evaluate(() => S.fin.map((r) => ({ art: r.art, betrag: r.betrag, datum: r.datum, kat: r.kat, text: r.text, quelle: r.quelle })));
  expect(rows).toEqual(
    expect.arrayContaining([
      { art: "ausgabe", betrag: 120, datum: "2026-06-03", kat: "Location und Raummiete", text: "Café Beispiel – Raummiete Juni; Meetup", quelle: "csv" },
      expect.objectContaining({ art: "einnahme", betrag: 245.5, kat: "Meetup-Tickets" }),
      expect.objectContaining({ art: "ausgabe", betrag: 12.99, kat: "Software und IT" }),
      expect.objectContaining({ art: "einnahme", betrag: 1234, kat: "Sonstige Einnahmen" }),
    ]),
  );
  expect(JSON.stringify(rows)).not.toContain("DE89370400440532013000");
  // dieselbe Datei erneut: nichts doppelt
  await page.click('button[data-a="finCsv"]');
  await page.fill("#finCsvText", CSV);
  await page.click('button[data-a="finCsvCheck"]');
  await expect(page.locator("#finCsvRes")).toContainText("0 neue Buchungen");
  await expect(page.locator("#finCsvRes")).toContainText("4 doppelte übersprungen");
  // ungeeignete Datei
  await page.fill("#finCsvText", "a;b\n1;2");
  await page.click('button[data-a="finCsvCheck"]');
  await expect(page.locator("#finCsvRes")).toContainText("nicht gefunden");
  // Datei-Auswahl (Kontoauszug als Datei)
  await page.setInputFiles("#finFile", { name: "auszug.csv", mimeType: "text/csv", buffer: Buffer.from("Datum,Betrag,Beschreibung\n2026-06-09,-5.50,Versicherung Test\n") });
  await page.click('button[data-a="finCsvCheck"]');
  await expect(page.locator("#finCsvRes")).toContainText("1 neue Buchungen");
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test("Schutz: keine Zahlungen, kein Bankzugang; Finanzeinträge nur durch den Gründer", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => ({ pay: mayRun("payment.trigger", "gruender").ok, bank: mayRun("bank.connect", "gruender").ok, auto: mayRun("fin.edit", "auto").ok, gr: mayRun("fin.edit", "gruender").ok, imp: mayRun("fin.import", "auto").ok }));
  expect(r).toEqual({ pay: false, bank: false, auto: false, gr: true, imp: false });
  // kein Programmcode für Bankverbindungen oder Zahlungen im Finanzmodul
  const src = await (await page.request.get("/js/finance.js")).text();
  expect(src).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
});

test("Synchronisierung und Backup: Finanzeinträge werden geprüft, zusammengeführt und Konflikte erkannt; Ungültiges verworfen", async ({ page }) => {
  await open(page);
  await load(page, finState());
  const r = await page.evaluate(() => {
    const other = clone(S);
    const sw = other.fin.find((x) => x.id === "fi-sw");
    sw.betrag = 70;
    touch(sw);
    other.fin.push({ id: "fi-neu", art: "einnahme", betrag: 80, datum: "2026-06-10", kat: "Kooperationen", text: "x", updatedAt: Date.now() });
    other.fin.push({ id: "fi-bad", art: "zahlung", betrag: 5, datum: "2026-06-10" }); // unbekannte Art
    other.fin.push({ id: "fi-neg", art: "ausgabe", betrag: -5, datum: "2026-06-10" }); // negativ
    other.fin.push({ id: "fi-dat", art: "ausgabe", betrag: 5, datum: "gestern" });
    // gleichzeitig lokal geändert → Konflikt (beide Stände bleiben erhalten)
    const loc = S.fin.find((x) => x.id === "fi-raum");
    const oth = other.fin.find((x) => x.id === "fi-raum");
    loc.betrag = 410;
    touch(loc);
    oth.betrag = 420;
    oth.updatedAt = loc.updatedAt + 5;
    oth.revs = (oth.revs || []).filter((x) => x !== loc.updatedAt);
    const inc = cleanIncoming(other, null);
    const rep = mergeInto(S, inc);
    return { skipped: inc.skipped, sw: S.fin.find((x) => x.id === "fi-sw").betrag, neu: !!S.fin.find((x) => x.id === "fi-neu"), bad: S.fin.some((x) => ["fi-bad", "fi-neg", "fi-dat"].includes(x.id)), conflicts: openConflicts(S).filter((c) => c.coll === "fin").length, added: rep.added };
  });
  expect(r.skipped).toBe(3);
  expect(r.sw).toBe(70);
  expect(r.neu).toBe(true);
  expect(r.bad).toBe(false);
  expect(r.conflicts).toBe(1);
  // Backup enthält die Finanzen und lässt sich geprüft wieder einlesen (Rundlauf ohne Verlust)
  const b = await page.evaluate(async () => {
    const bk = await makeBackup();
    const p = parseBackup(JSON.stringify(bk));
    const inc = cleanIncoming(p.data, null);
    return { schema: bk.schema, n: bk.data.fin.length, back: inc.fin.length, skipped: inc.skipped };
  });
  expect(b.schema).toBe(SCHEMA);
  expect(b.back).toBe(b.n);
  expect(b.skipped).toBe(0);
});
