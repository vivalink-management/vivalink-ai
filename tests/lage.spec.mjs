// Lage und Fristen (ab 2.32): funktionsübergreifendes Lagebild, gemeinsamer Kalender für Fristen und Wiedervorlagen
// (Aufgaben, Maßnahmen, Finanzen, Entscheidungen, Instagram, Meetup, Agent-Eingang) und wiederkehrende Aufgaben.
// Prüft Rechenwege mit festen Daten, Datenschutz (Inhalte des Agent-Eingangs nie in Texten für Bericht/KI),
// Oberfläche (iPhone/iPad), Synchronisierung/Backup der neuen Aufgabenfelder. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { open, expectToast } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const T = "2026-06-17"; // Mittwoch
const fin = (o) => ({ id: "fi-" + Math.random().toString(36).slice(2, 10), plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
const task = (o) => ({ id: "t-" + Math.random().toString(36).slice(2, 10), prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: 1, ...o });
const GEHEIM = "Betreff Kundin Beispiel Storno 4711";
function state() {
  const s = v2State();
  s.tasks = [
    task({ id: "t-ueber", title: "Überfällige Aufgabe", due: "2026-06-10", prio: "hoch" }),
    task({ id: "t-heute", title: "Heutige Aufgabe", due: T }),
    task({ id: "t-fr", title: "Freitagsaufgabe", due: "2026-06-19", rep: "woche" }),
    task({ id: "t-naechste", title: "Aufgabe nächste Woche", due: "2026-06-24" }),
    task({ id: "t-weit", title: "Zu weit weg", due: "2026-08-30" }),
    task({ id: "t-done", title: "Erledigt", due: "2026-06-12", done: true }),
    task({ id: "t-ms", title: "Maßnahme Erinnerungen", measure: { checkAt: "2026-06-20", finding: "x", metric: "reg_week" } }),
  ];
  s.fin = [
    fin({ id: "fi-stand", art: "stand", betrag: 900, datum: "2026-05-01", kat: "Geschäftskonto" }),
    fin({ id: "fi-miete", art: "ausgabe", betrag: 800, datum: "2026-01-25", kat: "Location und Raummiete", rhythmus: "monat", text: "Raummiete" }),
    fin({ id: "fi-ein", art: "einnahme", betrag: 120, datum: "2026-06-30", kat: "Meetup-Tickets", plan: true, text: "Tickets Juli" }),
  ];
  s.dec = [
    { id: "de-p", titel: "Format A", frage: "", status: "entschieden", kriterien: [{ n: "Wirkung", g: 3 }], optionen: [{ n: "A", p: [3] }, { n: "B", p: [1] }], gewaehlt: 0, prognose: {}, pruefAm: "2026-06-22", erstellt: "2026-05-01", updatedAt: 1 },
    { id: "de-o", titel: "Format B offen", frage: "", status: "offen", kriterien: [], optionen: [], prognose: {}, pruefAm: "", erstellt: "2026-06-10", updatedAt: 1 },
  ];
  s.meetup = { date: "2026-06-26", place: "Testort", goal: "12", note: "", updatedAt: 1 };
  return s;
}
const load = (page, s) =>
  page.evaluate(async (s) => {
    S = s;
    migrate();
    S.dec = S.dec.map(cleanDec).filter(Boolean);
    S.studio.posts.push({ id: "p-frei", title: "Rückblick Meetup", status: "freigegeben", date: "2026-06-18", time: "18:00", demo: false, updatedAt: 1 });
    S.studio.posts.push({ id: "p-demo", title: "Demo", status: "freigegeben", date: "2026-06-18", demo: true, updatedAt: 1 });
    await save();
    render();
  }, s);

test("Fristen: alle Quellen, Überfälliges hervorgehoben, Zeitraum begrenzt, sortiert und nach Wochen gruppiert", async ({ page }) => {
  await open(page);
  await load(page, state());
  const r = await page.evaluate(
    ({ t, geheim }) => {
      AGENT.items = [{ id: "ag1", status: "offen", titel: geheim, sev: 2, due: new Date("2026-06-16T10:00").getTime(), extern: true, quelle: "email" }, { id: "ag2", status: "erledigt", titel: "alt", due: 1 }];
      const I = lageItems(S, t);
      return { I: I.map((x) => [x.d, x.src, x.title, x.sev, x.a, x.id]), G: lageGruppen(I, t).map((g) => [g.k, g.L.map((x) => x.title)]) };
    },
    { t: T, geheim: GEHEIM },
  );
  const titles = r.I.map((x) => x[2]);
  // Aufgaben: offen mit Frist im Zeitraum; erledigte und zu weit entfernte nicht
  expect(titles).toEqual(expect.arrayContaining(["Überfällige Aufgabe", "Heutige Aufgabe", "Freitagsaufgabe", "Aufgabe nächste Woche", "Wirkung prüfen: Maßnahme Erinnerungen"]));
  expect(titles).not.toContain("Zu weit weg");
  expect(titles).not.toContain("Erledigt");
  // Finanzen: monatliche Miete am 25.06. (wiederkehrend), geplanter Eingang am 30.06., Kontostand-Wiedervorlage 30 Tage nach dem 01.05. (überfällig)
  expect(r.I).toContainEqual(["2026-06-25", "fin", "Zahlung: Raummiete · 800,00 €", 2, "fin", ""]);
  expect(r.I).toContainEqual(["2026-06-30", "fin", "Eingang erwartet: Tickets Juli · 120,00 €", 1, "fin", ""]);
  expect(r.I).toContainEqual(["2026-05-31", "fin", "Kontostand abgleichen", 2, "fin", ""]);
  // Entscheidungen: Prüftermin und Wiedervorlage 14 Tage nach Anlage einer offenen Entscheidung
  expect(r.I).toContainEqual(["2026-06-22", "dec", "Entscheidung auswerten: Format A", 1, "decOpen", "de-p"]);
  expect(r.I).toContainEqual(["2026-06-24", "dec", "Entscheiden oder verwerfen: Format B offen", 1, "decOpen", "de-o"]);
  // Instagram ohne Demo-Beiträge, Meetup, Agent-Eingang (nur offene mit Frist; überfällig → mindestens Stufe 2)
  expect(r.I).toContainEqual(["2026-06-18", "post", "Veröffentlichen: Rückblick Meetup", 2, "stOpenNext", "p-frei"]);
  expect(titles).not.toContain("Veröffentlichen: Demo");
  expect(r.I).toContainEqual(["2026-06-26", "meetup", "Meetup · Testort", 1, "tab", "meetup"]);
  expect(r.I).toContainEqual(["2026-06-16", "agent", GEHEIM, 2, "agent", ""]);
  expect(titles).not.toContain("alt");
  // sortiert nach Datum
  const d = r.I.map((x) => x[0]);
  expect(d).toEqual([...d].sort());
  // Gruppen: Mittwoch 17.06. → diese Woche bis So 21.06., nächste Woche bis So 28.06.
  const G = Object.fromEntries(r.G);
  expect(Object.keys(G)).toEqual(["ueber", "heute", "woche", "naechste", "spaeter"]);
  expect(G.ueber).toEqual(expect.arrayContaining(["Überfällige Aufgabe", "Kontostand abgleichen", GEHEIM]));
  expect(G.heute).toEqual(["Heutige Aufgabe"]);
  expect(G.woche).toEqual(expect.arrayContaining(["Freitagsaufgabe", "Veröffentlichen: Rückblick Meetup", "Wirkung prüfen: Maßnahme Erinnerungen"]));
  expect(G.naechste).toEqual(expect.arrayContaining(["Aufgabe nächste Woche", "Zahlung: Raummiete · 800,00 €", "Meetup · Testort"]));
  expect(G.spaeter).toEqual(expect.arrayContaining(["Eingang erwartet: Tickets Juli · 120,00 €"]));
});

test("Lagebild: Zustände je Bereich aus belegbaren Daten (Aufgaben, Finanzen, Entscheidungen, Agent, E-Mail, Webseite)", async ({ page }) => {
  await open(page);
  await load(page, state());
  const r = await page.evaluate((t) => {
    const ohne = lageBereiche(S, t);
    window.VL_AGENT_URL = "https://agent.example.invalid";
    const now = Date.now();
    AGENT.status = {
      letzterLauf: now - 600e3,
      einstellungen: { notaus: false },
      gesundheit: { ok: false, checks: [] },
      email: { bereit: true, verbunden: false, widerrufen: now - 3600e3 },
      webseite: { url: "https://web.example.invalid/", pruefung: { at: now, sicherheit: ["hsts"], defekt: ["/kontakt"] } },
      ueberwachung: { at: now, ziele: [{ key: "webseite", name: "Webseite", ok: true, ms: 420 }] },
    };
    AGENT.items = [{ id: "a", status: "offen" }];
    const mit = lageBereiche(S, t, now);
    window.VL_AGENT_URL = "";
    AGENT.status = null;
    AGENT.items = [];
    const m = (L) => Object.fromEntries(L.map((b) => [b.k, [b.st, b.text]]));
    return { ohne: m(ohne), mit: m(mit) };
  }, T);
  expect(r.ohne.aufgaben[0]).toBe("warn");
  expect(r.ohne.aufgaben[1]).toContain("1 überfällig");
  // Finanzen: Stand 900 − Miete Mai/Juni → Reichweite unter 3 Monaten → kritisch, mit Kennzeichnung als Einschätzung
  expect(r.ohne.fin[0]).toBe("bad");
  expect(r.ohne.fin[1]).toMatch(/Stand .*€/);
  expect(r.ohne.dec).toEqual(["ok", "1 offen"]);
  expect(r.ohne.agent).toEqual(["leer", "noch nicht freigegeben"]);
  expect(r.ohne.email).toBeUndefined();
  expect(r.mit.agent[0]).toBe("warn");
  expect(r.mit.agent[1]).toContain("Gesundheitscheck mit Befunden");
  expect(r.mit.agent[1]).toContain("1 im Eingang");
  expect(r.mit.email).toEqual(["bad", "Zugang widerrufen – neu verbinden"]);
  expect(r.mit.web[0]).toBe("bad");
  expect(r.mit.web[1]).toBe("erreichbar (420 ms) · 1 defekter Link · 1 Sicherheitshinweis"); // 2.38: korrekte Einzahl statt „(e)“
});

test("Datenschutz: Inhalte des Agent-Eingangs nie in Wochenbericht, KI-Werkzeug oder „Heute zu tun“ – nur als Anzahl", async ({ page }) => {
  await open(page);
  await load(page, state());
  const r = await page.evaluate(
    ({ geheim }) => {
      AGENT.items = [{ id: "ag1", status: "offen", titel: geheim, sev: 3, due: Date.now() - 864e5, extern: true, quelle: "email" }];
      const lt = lageText();
      const wr = weeklyReport().text;
      const tool = JSON.stringify(TOOLS.fristen.run());
      const td = todayList();
      return { lt: JSON.stringify(lt), wr, tool, td: JSON.stringify(td), tdAg: td.find((x) => x.a === "agent") };
    },
    { geheim: GEHEIM },
  );
  for (const x of [r.lt, r.wr, r.tool, r.td]) {
    expect(x).not.toContain(GEHEIM);
    expect(x).not.toContain("4711");
  }
  expect(r.wr).toContain("LAGEBILD (alle Bereiche)");
  expect(r.wr).toContain("FRISTEN UND WIEDERVORLAGEN (14 TAGE)");
  expect(r.wr).toContain("Agent-Eingang: 1 Eintrag mit Frist (Inhalte nur in der App)");
  expect(r.tool).toContain("Frist: ");
  expect(r.tdAg).toMatchObject({ title: "Agent-Eingang: 1 Frist überfällig", rank: 75 });
});

test("Wiederkehrende Aufgaben: nächste Frist (Monatsende, verspätet), Abhaken legt genau eine Folgeaufgabe an, Wiederöffnen entfernt nur unveränderte", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const n = (d, rep, t) => repNextDue(d, rep, t);
    const calc = [n("2026-01-31", "monat", "2026-01-31"), n("2024-01-31", "monat", "2024-01-31"), n("2026-11-30", "quartal", "2026-11-30"), n("2026-06-01", "woche", "2026-06-17"), n("", "woche", "2026-06-17")];
    const T = { tasks: [{ id: "a1", title: "Kontostand abgleichen", prio: "mittel", area: "Finanzen", due: "2026-06-01", rep: "monat", done: true, updatedAt: 1 }] };
    const f1 = taskRepeat(T.tasks[0], T, "2026-06-17");
    const f2 = taskRepeat(T.tasks[0], T, "2026-06-17"); // zweites Abhaken (z. B. Synchronisierung): keine Dublette
    T.tasks[0].done = false;
    const weg = taskRepeat(T.tasks[0], T, "2026-06-17");
    // bearbeitete Folgeaufgabe bleibt beim Wiederöffnen erhalten
    T.tasks[0].done = true;
    const f3 = taskRepeat(T.tasks[0], T, "2026-06-17");
    f3.title = "Kontostand abgleichen (mit Belegen)";
    touch(f3);
    T.tasks[0].done = false;
    const bleibt = taskRepeat(T.tasks[0], T, "2026-06-17");
    // Eingangsprüfung
    const c = [cleanTask({ id: "x1", title: "a", rep: "täglich", wdhNext: "<b>" }), cleanTask({ id: "x2", title: "b", rep: "quartal", wdhNext: "abc123" }), cleanTask({ id: "x3", title: "c" })];
    return { calc, f1: f1 && { due: f1.due, rep: f1.rep, title: f1.title }, f2, weg: weg && weg.deleted, f3due: f3.due, bleibt, live: T.tasks.filter((x) => !x.deleted).length, c: c.map((x) => [x.rep, x.wdhNext, "rep" in x]) };
  });
  expect(r.calc).toEqual(["2026-02-28", "2024-02-29", "2027-02-28", "2026-06-22", "2026-06-24"]);
  expect(r.f1).toEqual({ due: "2026-07-01", rep: "monat", title: "Kontostand abgleichen" });
  expect(r.f2).toBeNull();
  expect(r.weg).toBe(true);
  expect(r.f3due).toBe("2026-07-01");
  expect(r.bleibt).toBeNull();
  expect(r.live).toBe(2);
  expect(r.c).toEqual([
    [undefined, undefined, false],
    ["quartal", "abc123", true],
    [undefined, undefined, false],
  ]);
});

test("Oberfläche: wiederkehrende Aufgabe anlegen und abhaken, Lage und Fristen öffnen und in den Bereich springen; nichts nach außen", async ({ page }) => {
  const ext = [];
  page.on("request", (r) => !/^http:\/\/127\.0\.0\.1/.test(r.url()) && !r.url().startsWith("data:") && ext.push(r.url()));
  await open(page);
  await page.click('nav button[data-id="tasks"]');
  await page.click('[data-a="newTask"]');
  await page.fill("#t-t", "Wochenplanung");
  await page.fill("#t-d", await page.evaluate(() => today()));
  await page.selectOption("#t-rep", "woche");
  await page.click('[data-a="saveTask"]');
  const x = await page.evaluate(() => S.tasks.find((y) => y.title === "Wochenplanung"));
  expect(x.rep).toBe("woche");
  await expect(page.locator(".tcard", { hasText: "Wochenplanung" }).first()).toContainText("wöchentlich");
  await page.click(`[data-a="toggle"][data-id="${x.id}"]`);
  await expectToast(page, "nächste Fälligkeit am");
  const nach = await page.evaluate(() => S.tasks.filter((y) => y.title === "Wochenplanung" && !y.deleted).map((y) => [y.done, y.due, y.rep]));
  const next = await page.evaluate(() => addDays(today(), 7));
  expect(nach).toEqual([
    [true, await page.evaluate(() => today()), "woche"],
    [false, next, "woche"],
  ]);
  // gespeichert (nach Neuladen vorhanden)
  await page.reload();
  await page.waitForFunction(() => typeof S !== "undefined" && S.tasks.some((y) => y.title === "Wochenplanung" && !y.done));
  // Lage und Fristen (ab 2.36 nur unter „Mehr“), Sprung zur Aufgabe
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="lage"]');
  await expect(page.locator("#lageBild")).toBeVisible();
  await expect(page.locator("#lageBild")).toContainText("Hintergrund-Agent");
  await expect(page.locator("#sheet")).toContainText("Wochenplanung");
  await page.locator('#sheet .lageitem', { hasText: "Wochenplanung" }).first().click();
  await expect(page.locator("#t-rep")).toHaveValue("woche");
  await page.click('[data-a="close"]');
  // Bereich „Aufgaben“ springt in den Reiter
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="lage"]');
  await page.click('#lageBild [data-id="tab:tasks"]');
  await expect(page.locator('nav button[data-id="tasks"]')).toHaveClass(/on|active/);
  expect(ext).toEqual([]);
});

test("Synchronisierung und Backup: Wiederholung und Verweis auf die Folgeaufgabe bleiben erhalten", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const a = { id: "r1", title: "Monatsabschluss", prio: "mittel", area: "Finanzen", due: "2026-06-30", after: "", done: true, rep: "monat", wdhNext: "r2", updatedAt: 5 };
    const b = { id: "r2", title: "Monatsabschluss", prio: "mittel", area: "Finanzen", due: "2026-07-31", after: "", done: false, rep: "monat", updatedAt: 5 };
    const inc = cleanIncoming({ v: SCHEMA, tasks: [a, b], memory: [], metrics: [] });
    return inc.tasks.map((x) => [x.id, x.rep, x.wdhNext || ""]);
  });
  expect(r).toEqual([
    ["r1", "monat", "r2"],
    ["r2", "monat", ""],
  ]);
});
