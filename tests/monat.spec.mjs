// Monatsabschluss, Finanzanalysen, Finanz-Entwürfe aus Belegen (ab 2.33, Datenversion 8) und Wochenplan mit Zeitbedarf.
// Prüft: Rechenwege mit festen Daten; Entwürfe aus E-Mail-Kopfzeilen erfinden nichts (Betrag, Nummer, Status, Frist, Art
// bleiben unbekannt); Übernahme nur mit Angaben des Gründers; keine Weitergabe von Betreff/Absender an KI-Werkzeuge,
// Wochenbericht oder „Heute zu tun“; Oberfläche (iPhone/iPad); Synchronisierung/Backup. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { open, expectToast } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const T = "2026-12-08"; // Dienstag
const fin = (o) => ({ id: "fi-" + Math.random().toString(36).slice(2, 10), plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
const BETREFF = "Ihre Rechnung Beispiel Kundin Muster";
const vorgang = (o) => ({ id: "ag-" + Math.random().toString(36).slice(2, 8), status: "offen", quelle: "email", extern: true, sev: 1, created: new Date("2026-11-20T09:00").getTime(), titel: "Rechnung oder Beleg: „" + BETREFF + "“", detail: "E-Mail von lieferant.example.com. Inhalt nur in Gmail bzw. auf dem Gerät öffnen – der Agent liest keine Nachrichtentexte.", ...o });
function state() {
  const s = v2State();
  s.fin = [
    fin({ id: "fi-st", art: "stand", betrag: 5000, datum: "2026-08-31", kat: "Geschäftskonto" }),
    fin({ id: "fi-st2", art: "stand", betrag: 4100, datum: "2026-12-02", kat: "Geschäftskonto" }),
    fin({ id: "fi-sw", art: "ausgabe", betrag: 100, datum: "2026-01-10", kat: "Software und IT", rhythmus: "monat" }),
    fin({ id: "fi-r9", art: "ausgabe", betrag: 400, datum: "2026-09-15", kat: "Location und Raummiete" }),
    fin({ id: "fi-r10", art: "ausgabe", betrag: 400, datum: "2026-10-15", kat: "Location und Raummiete" }),
    fin({ id: "fi-r11", art: "ausgabe", betrag: 600, datum: "2026-11-15", kat: "Location und Raummiete" }),
    fin({ id: "fi-t9", art: "einnahme", betrag: 300, datum: "2026-09-16", kat: "Meetup-Tickets" }),
    fin({ id: "fi-t10", art: "einnahme", betrag: 300, datum: "2026-10-16", kat: "Meetup-Tickets" }),
    fin({ id: "fi-t11", art: "einnahme", betrag: 450, datum: "2026-11-16", kat: "Meetup-Tickets" }),
    fin({ id: "fi-so", art: "ausgabe", betrag: 20, datum: "2026-11-03", kat: "Sonstige Ausgaben" }),
    fin({ id: "fi-pl", art: "ausgabe", betrag: 80, datum: "2026-11-28", kat: "Marketing", plan: true }),
  ];
  s.tasks = [];
  return s;
}
const load = (page, s) => page.evaluate(async (s) => ((S = s), migrate(), await save(), render()), s);

test("Monatsabschluss: Summen, Kategorien, Vergleich, Kontostand, Checkliste; Analyse mit Kostendeckung und Meetup-Deckung", async ({ page }) => {
  await open(page);
  await load(page, state());
  const r = await page.evaluate((t) => {
    const m = monthClose(S, "2026-11", t);
    return { m: { cur: m.cur, prev: m.prev, avg: m.avg, kat: m.kat, standEnde: m.standEnde, check: m.check.map((c) => [c.k, c.ok]), offen: m.offen, laufend: m.laufend, geplant: m.geplant.length }, text: monthCloseText(m), ana: finAnalyse(S, t).map((x) => [x.k, x.text]) };
  }, T);
  expect(r.m.cur).toMatchObject({ ein: 450, aus: 720, fix: 100, var: 620, erg: -270 });
  expect(r.m.prev).toMatchObject({ ein: 300, aus: 500, erg: -200 });
  expect(r.m.avg).toEqual({ ein: 200, aus: 366.67, erg: -166.67 }); // Ø Okt, Sep, Aug (Aug nur Software 100)
  expect(r.m.kat[0]).toEqual({ art: "ausgabe", kat: "Location und Raummiete", betrag: 600 });
  // Stand 31.08. 5000 − Sep (100+400−300) − Okt (200) − Nov (270) = 4330
  expect(r.m.standEnde).toBe(4330);
  expect(r.m.check).toEqual([
    ["stand", true], // Stand vom 02.12. liegt im Fenster bis 10 Tage nach Monatsende
    ["entwurf", true],
    ["sonst", true],
    ["geplant", false], // geplanter Marketing-Posten im November offen
  ]);
  expect(r.m.laufend).toBe(false);
  expect(r.text).toContain("Ergebnis: −270,00 €".replace("−", "-"));
  expect(r.text).not.toContain("fi-");
  const ana = Object.fromEntries(r.ana);
  expect(ana.meetup).toBe("Meetup im Nov. 26: Tickets 450,00 €, Raumkosten 600,00 € → Deckung 75 %.");
  expect(ana.abw).toMatch(/\+96 % gegenüber dem Durchschnitt der Vormonate \(366,67 €\)/);
  expect(ana.deckung).toMatch(/^Kostendeckung/);
  expect(ana.luecke).toMatch(/fehlen im Schnitt/);
});

test("Finanz-Entwürfe aus E-Mail-Kopfzeilen: nichts erfunden, alle fehlenden Angaben unbekannt, keine Dubletten, nur Rechnung/Mahnung", async ({ page }) => {
  await open(page);
  await load(page, state());
  const r = await page.evaluate(
    async ({ v }) => {
      AGENT.items = [
        v,
        { ...v, id: "ag-m", titel: "Zahlungserinnerung oder Mahnung: „Zahlungserinnerung 123,45 EUR Rechnung 2026-0815 fällig 15.12.“" },
        { ...v, id: "ag-k", titel: "Kundenanfrage: „Frage zum Meetup“" },
        { ...v, id: "ag-x", extern: false },
        { ...v, id: "ag-w", quelle: "webseite" },
      ];
      const n1 = await belegeAuto();
      const n2 = await belegeAuto(); // erneuter Abruf: keine Dubletten
      return { n1, n2, B: S.belege.map((e) => ({ ...e })), fehlt: S.belege.map(belegFehlt), log: ACTIONS.filter((a) => a.name === "fin.entwurf").map((a) => [a.by, a.ok]) };
    },
    { v: vorgang({ id: "ag-r" }) },
  );
  expect(r.n1).toBe(2);
  expect(r.n2).toBe(0);
  expect(r.B.map((e) => e.ref).sort()).toEqual(["ag-m", "ag-r"]);
  for (const e of r.B) {
    // aus Kopfzeilen nie abgeleitet – auch nicht, wenn der Betreff Zahlen enthält
    expect(e).toMatchObject({ quelle: "email", art: null, betrag: null, nummer: null, status: null, frist: null, zustand: "entwurf", von: "lieferant.example.com", datum: "2026-11-20" });
  }
  expect(r.fehlt[0]).toEqual(["Art (Ausgabe/Einnahme)", "Betrag", "Rechnungsnummer", "Zahlungsstatus", "Zahlungsfrist"]);
  expect(r.B.find((e) => e.ref === "ag-m").kategorie).toBe("mahnung");
  expect(r.log).toEqual([["auto", true]]);
  // Finanzen unverändert: Entwürfe zählen nicht in Liquidität und Prognose
  expect(await page.evaluate(() => finLive().length)).toBe(11);
});

test("Übernahme nur mit Art, Betrag, Datum; „offen“ → geplanter Posten zur Frist, „bezahlt“ → gebucht; Eingangsprüfung", async ({ page }) => {
  await open(page);
  await load(page, state());
  const r = await page.evaluate(() => {
    const e = cleanBeleg({ id: "be-1", quelle: "email", titel: "Rechnung", kategorie: "rechnung", datum: "2026-11-20" });
    const ohne = belegZuFin(e, {});
    const offen = belegZuFin(e, { art: "ausgabe", betrag: 119, datum: "2026-11-20", status: "offen", frist: "2026-12-15", nummer: "R-77", kat: "Software und IT" });
    const bez = belegZuFin(e, { art: "ausgabe", betrag: 119, datum: "2026-11-20", status: "bezahlt", kat: "Software und IT" });
    const unb = belegZuFin(e, { art: "ausgabe", betrag: 50, datum: "2026-11-20", kat: "Software und IT" });
    const c = cleanBeleg({ id: "be-2", titel: "x <b>a@example.com</b> DE89370400440532013000", betrag: -5, status: "irgendwas", art: "spende", frist: "morgen", zustand: "?" });
    return { ohne, offen: offen.fin, bez: bez.fin, unb: unb.fin, c };
  });
  expect(r.ohne).toEqual({ ok: false, error: "Für die Übernahme fehlen Art, Betrag oder Datum" });
  expect(r.offen).toMatchObject({ art: "ausgabe", betrag: 119, datum: "2026-12-15", plan: true, kat: "Software und IT", text: "Rechnung (Nr. R-77)" });
  expect(r.bez).toMatchObject({ datum: "2026-11-20", plan: false });
  expect(r.unb).toMatchObject({ plan: true, datum: "2026-11-20" }); // Status unbekannt → nicht als bezahlt gebucht
  expect(r.c).toMatchObject({ betrag: null, status: null, art: null, frist: null, zustand: "entwurf" });
  expect(r.c.titel).not.toContain("@");
  expect(r.c.titel).not.toContain("DE89");
});

test("Datenschutz: Betreff und Absender der Entwürfe nie in KI-Werkzeugen, Wochenbericht, Lage-Text, Wochenplan-Text, Monatsabschluss-Text", async ({ page }) => {
  await open(page);
  await load(page, state());
  const r = await page.evaluate(
    async ({ v }) => {
      AGENT.items = [v];
      await belegeAuto();
      const t = today();
      return [
        JSON.stringify(TOOLS.finanzen.run()),
        JSON.stringify(TOOLS.fristen.run()),
        JSON.stringify(TOOLS.wochenplan.run()),
        weeklyReport().text,
        JSON.stringify(lageText()),
        wochenplanText(wochenplan(S, 0, t)).join("\n"),
        monthCloseText(monthClose(S, ymAdd(ym(t), -1), t)),
        typeof finSummary === "function" ? finSummary() : "",
        JSON.stringify(todayList()),
        JSON.stringify(findings().map((f) => [f.title, f.why, f.action])),
      ];
    },
    { v: vorgang({ id: "ag-p", created: Date.now() - 864e5 }) },
  );
  for (const x of r) {
    expect(x).not.toContain("Kundin Muster");
    expect(x).not.toContain("lieferant.example.com");
  }
  expect(r[3]).toContain("Finanz-Entwürfe aus Belegen: 1 zu prüfen (Inhalte nur in der App)");
  expect(r[9]).toContain("1 Finanz-Entwurf aus Belegen offen");
});

test("Wochenplan: Fristen nach Tagen, eigener Zeitbedarf vor Richtwert, Überfälliges heute, Kapazität und volle Tage, ohne Frist als Vorschlag", async ({ page }) => {
  await open(page);
  const r = await page.evaluate((t) => {
    const T = { ...S, fin: [], dec: [], belege: [], meetup: { date: "2026-12-11", place: "Testort" }, studio: { ...S.studio, posts: [] } };
    T.tasks = [
      { id: "w1", title: "Überfällig", prio: "hoch", area: "App", due: "2026-12-01", done: false, min: 90 },
      { id: "w2", title: "Mittwoch", prio: "mittel", area: "App", due: "2026-12-09", done: false },
      { id: "w3", title: "Mittwoch lang", prio: "mittel", area: "App", due: "2026-12-09", done: false, min: 240 },
      { id: "w4", title: "Nächste Woche", prio: "mittel", area: "App", due: "2026-12-15", done: false, min: 60 },
      { id: "w5", title: "Ohne Frist A", prio: "hoch", area: "App", due: "", done: false, min: 120 },
      { id: "w6", title: "Ohne Frist B", prio: "niedrig", area: "App", due: "", done: false },
    ];
    const p0 = wochenplan(T, 0, t, null),
      p1 = wochenplan(T, 1, t, 8),
      pk = wochenplan(T, 0, t, 6);
    const kurz = (p) => ({ tage: p.tage.map((g) => [g.d, g.min, g.L.map((x) => [x.title, x.min, x.geschaetzt])]).filter((g) => g[2].length), geplant: p.geplant, geschaetzt: p.geschaetzt, ueber: p.ueber, volle: p.volleTage, ohne: p.ohne.map((x) => x.title), termine: p.termine.map((x) => x.title), erster: p.tage[0].d });
    return { p0: kurz(p0), p1: kurz(p1), pk: kurz(pk), text: wochenplanText(p0) };
  }, T);
  expect(r.p0.erster).toBe("2026-12-08"); // diese Woche ab heute
  expect(r.p0.tage).toEqual([
    ["2026-12-08", 90, [["Überfällig", 90, false]]],
    ["2026-12-09", 270, [["Mittwoch", 30, true], ["Mittwoch lang", 240, false]]],
  ]);
  expect(r.p0.geplant).toBe(360);
  expect(r.p0.geschaetzt).toBe(30);
  expect(r.p0.volle).toEqual(["2026-12-09"]);
  expect(r.p0.termine).toEqual(["Meetup · Testort"]);
  expect(r.p0.ohne).toEqual(["Ohne Frist A", "Ohne Frist B"]); // ohne Kapazität höchstens 3 Vorschläge
  // Kapazität 6 Std. = 360 Min. → genau ausgelastet, keine Vorschläge ohne Frist mehr
  expect(r.pk.ueber).toBe(0);
  expect(r.pk.ohne).toEqual([]);
  // nächste Woche: nur die Aufgabe vom 15.12.; Kapazität 8 Std. → Vorschläge passen hinein
  expect(r.p1.tage).toEqual([["2026-12-15", 60, [["Nächste Woche", 60, false]]]]);
  expect(r.p1.ohne).toEqual(["Ohne Frist A", "Ohne Frist B"]);
  expect(r.text[0]).toBe("Wochenplan 7.12.2026 – 13.12.2026: 6 Std. eingeplant (davon 30 Min. nach Richtwerten geschätzt), Kapazität nicht festgelegt");
});

// Vor höchstens n Tagen, aber im laufenden Monat (ab 2.62): Am 1. und 2. eines Monats lag „vor 2 Tagen“ im Vormonat, der
// Beleg-Entwurf zählte dann zum Vormonat und der Test scheiterte.
const imMonat = (n) => {
  const jetzt = new Date();
  return Math.max(jetzt.getTime() - n * 864e5, new Date(jetzt.getFullYear(), jetzt.getMonth(), 1).getTime());
};

test("Oberfläche: Monatsabschluss festhalten, Beleg prüfen und übernehmen, Wochenplan mit Kapazität; nichts nach außen", async ({ page }) => {
  const ext = [];
  page.on("request", (r) => !/^http:\/\/127\.0\.0\.1/.test(r.url()) && !r.url().startsWith("data:") && ext.push(r.url()));
  await open(page);
  await page.evaluate(async ({ v }) => {
    const t = today(),
      vm = ymAdd(ym(t), -1);
    const f = (o) => ({ id: "fi-" + Math.random().toString(36).slice(2, 8), plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
    S.fin = [f({ art: "stand", betrag: 2000, datum: vm + "-01", kat: "Geschäftskonto" }), f({ art: "ausgabe", betrag: 50, datum: vm + "-05", kat: "Software und IT" })];
    S.tasks.push({ id: "ui-t", title: "Angebot schreiben", prio: "hoch", area: "Marketing", due: t, after: "", done: false, min: 45, updatedAt: 1 });
    AGENT.items = [v];
    await belegeAuto();
    await save();
    render();
  }, { v: vorgang({ id: "ag-ui", created: imMonat(2) }) });
  // Monatsabschluss über Finanzen
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="fin"]');
  await page.click('button[data-a="mab"]');
  await expect(page.locator("#mabZahlen")).toBeVisible();
  await expect(page.locator("#mabCheck")).toContainText("Kontostand zum Monatsende eintragen"); // Entwurf ist vom laufenden Monat, nicht vom Vormonat
  await expect(page.locator("#mabCheck")).toContainText("Keine offenen Finanz-Entwürfe für den Monat");
  await page.click('[data-a="mabDone"]');
  await expect(page.locator("#mabDone")).toBeVisible();
  expect(await page.evaluate(() => monthClose(S, ymAdd(ym(today()), -1)).erledigt)).toBe(true);
  // Beleg prüfen: unbekannt sichtbar, Übernahme ohne Betrag abgelehnt, mit Angaben als geplanter Posten
  await page.click('#sheet [data-a="belege"]');
  await expect(page.locator(".belegfehlt").first()).toContainText("Betrag");
  await page.click('[data-a="belEdit"]');
  await expect(page.locator("#belBetrag")).toHaveAttribute("placeholder", "unbekannt");
  await page.click('[data-a="belUebernehmen"]');
  await expectToast(page, "fehlen Art, Betrag oder Datum");
  await page.selectOption("#belArt", "ausgabe");
  await page.fill("#belBetrag", "59,90");
  await page.selectOption("#belStatus", "offen");
  await page.click('[data-a="belUebernehmen"]');
  await expectToast(page, "geplanter Posten");
  const s = await page.evaluate(() => ({ b: S.belege.map((e) => [e.zustand, e.betrag, e.status, !!e.finId]), f: S.fin.filter((x) => x.plan).map((x) => [x.betrag, x.art]) }));
  expect(s.b).toEqual([["uebernommen", 59.9, "offen", true]]);
  expect(s.f).toEqual([[59.9, "ausgabe"]]);
  // Wochenplan (ab 2.36 unter „Mehr“); Kapazität speichern
  await page.click('#sheet [data-a="fin"]');
  await page.click('#sheet button[data-a="close"]');
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="wp"]');
  await expect(page.locator("#wpKopf")).toContainText("Kapazität nicht festgelegt");
  await expect(page.locator("#sheet")).toContainText("Angebot schreiben");
  await expect(page.locator("#sheet")).toContainText("45 Min.");
  await page.fill("#wpKap", "1");
  await page.click('[data-a="wpKapSave"]');
  await expect(page.locator("#wpKopf")).toContainText("von 1 Std. verplant");
  await page.click('[data-a="wpWoche"][data-id="1"]');
  await expect(page.locator("#wpKopf")).toBeVisible();
  // Zeitbedarf im Aufgabenformular
  await page.click('[data-a="close"]');
  await page.click('nav button[data-id="tasks"]');
  await page.click('[data-a="editTask"][data-id="ui-t"]');
  await expect(page.locator("#t-min")).toHaveValue("45");
  await page.fill("#t-min", "60");
  await page.click('[data-a="saveTask"]');
  expect(await page.evaluate(() => S.tasks.find((x) => x.id === "ui-t").min)).toBe(60);
  expect(ext).toEqual([]);
});

test("Synchronisierung und Backup: Entwürfe werden verlustfrei zusammengeführt, Konflikte erkannt, Löschung übertragen", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const T = { ...clone(S), belege: [cleanBeleg({ id: "be-a", titel: "A", updatedAt: 5 }), cleanBeleg({ id: "be-b", titel: "B", updatedAt: 5 })] };
    const inc = cleanIncoming({ v: SCHEMA, tasks: [], memory: [], metrics: [], belege: [{ id: "be-a", titel: "A", betrag: 10, updatedAt: 9 }, { id: "be-b", titel: "B", deleted: true, updatedAt: 9 }, { id: "be-c", titel: "C", updatedAt: 3 }, { id: "<x>", titel: "kaputt" }] }, null);
    const rep = mergeInto(T, inc);
    return { skipped: inc.skipped, B: T.belege.map((e) => [e.id, e.betrag, e.deleted]).sort(), added: rep.added };
  });
  expect(r.skipped).toBe(1);
  expect(r.B).toEqual([
    ["be-a", 10, false],
    ["be-b", null, true],
    ["be-c", null, false],
  ]);
});
