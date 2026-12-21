// Version 2.38.0: bereichsübergreifendes Lagebild (fünf wichtigste Maßnahmen, Phase, wer handelt), Lernen aus Rückmeldungen,
// Finanzen (laufende Kosten unbekannt ≠ 0 €, 12 Monate, Hinweise zu Finanz-Entwürfen), strukturierter Arbeitsauftrag,
// Instagram phasenbewusst (kein Rückblick ohne Beleg, kein Registrierungsaufruf vor dem Start), Integrität, Fehlerzustände,
// Wochenplan mit Terminen, Oberflächenkorrekturen. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const mem = (id, cat, title, text, extra = {}) => ({ id, cat, title, text, status: "confirmed", active: true, private: false, date: day(-5), createdAt: Date.now() - 5e5, updatedAt: Date.now() - 5e5, ...extra });

const FRAGE = "Was sind aktuell die fünf wichtigsten Maßnahmen für Vivalink, warum sind sie wichtig und welche davon kannst du vollständig selbstständig erledigen?";

test("Praxisfrage „fünf wichtigste Maßnahmen“: lokal fünf Maßnahmen (auch neu abgeleitete), mit Begründung und wer handelt – auch bei nur drei Aufgaben", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (d) => {
    S.tasks = [
      { id: "a1", title: "Raum für Testtreffen anfragen", prio: "hoch", area: "Meetup", due: d.p1, done: false, updatedAt: Date.now() },
      { id: "a2", title: "Testtext für die Webseite schreiben", prio: "mittel", area: "Webseite", due: d.p5, done: false, updatedAt: Date.now() },
      { id: "a3", title: "Testliste ordnen", prio: "niedrig", area: "App", due: "", done: false, updatedAt: Date.now() },
    ];
    S.memory.push({ id: "mk1", cat: "App", title: "Kunden-App Stand", text: "Die Kunden-App ist noch nicht veröffentlicht (Testangabe).", status: "confirmed", active: true, private: false, date: d.m5, createdAt: 1, updatedAt: 1 });
    await save();
    render();
    const ph = kxPhase();
    const M = kxMassnahmen(S, 5);
    const a = await localAnswer({ topic: null }, d.frage);
    const txt = a.blocks.map((b) => b.t).join("\n");
    return { phase: ph.id, n: M.length, arten: M.map((m) => m.art), wer: M.map((m) => m.wer), warum: M.every((m) => m.warum && m.warum.length > 5), txt, anzahl: kxAnzahl(d.frage), focus: kiFocus(d.frage) };
  }, { p1: day(1), p5: day(5), m5: day(-5), frage: FRAGE });
  expect(r.anzahl).toBe(5);
  expect(r.focus.massnahmen).toBeTruthy();
  expect(r.focus.aufgaben).toBeFalsy(); // „erledigen“ löst nicht mehr die reine Aufgabenliste aus
  expect(r.phase).toBe("vor_start");
  expect(r.n).toBe(5); // nicht nur die drei Aufgaben
  expect(r.arten).toContain("neu");
  expect(r.arten).toContain("vorhanden");
  expect(r.warum).toBe(true);
  expect(r.txt).toMatch(/Lage: Kunden-App vor der Veröffentlichung/);
  expect(r.txt).toMatch(/selbst/i);
  expect(r.txt).not.toMatch(/nur 3|nur drei/i);
  expect(g.errors).toEqual([]);
});

test("KI-Datenlage zur Maßnahmen-Frage: Lagebild zuerst, Prüfung verlangt Maßnahmen und Aussage zur Selbstständigkeit", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (frage) => {
    S.tasks = [{ id: "b1", title: "Testaufgabe Eins", prio: "hoch", area: "App", due: "", done: false, updatedAt: Date.now() }];
    await save();
    const dl = await kiDatenlage({ freigaben: { aufgaben: true, kennzahlen: true, meetup: true, instagram: true, gedaechtnis: true, technik: true, finanzen: true } }, "beratung", frage);
    const M = kxMassnahmen(S, 5);
    const aufgeben = "Es gibt nur eine Aufgabe, daher kann ich keine fünf Maßnahmen nennen.";
    const gut = M.map((m, i) => i + 1 + ". " + m.titel + " – wichtig, weil " + m.warum).join("\n") + "\nSelbstständig erledige ich: Fristen planen und Entwürfe vorbereiten.";
    return { first: dl.text.split("\n")[0], hatText: /MASSNAHMEN/.test(dl.text), schlecht: focusFlaws(aufgeben, dl.focus, dl.text), gut: focusFlaws(gut, dl.focus, dl.text) };
  }, FRAGE);
  expect(r.first).toBe("### lagebild");
  expect(r.hatText).toBe(true);
  expect(r.schlecht.length).toBeGreaterThan(0);
  expect(r.gut).toEqual([]);
  expect(g.external).toEqual([]);
});

test("Phase: Meetup-Datum allein belegt keine Durchführung; Region aus bestätigtem Wissen übernehmen und zurücknehmen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (d) => {
    S.meetup = { date: d.m3, place: "Testort", goal: "10", note: "", updatedAt: 1 };
    S.memory.push({ id: "rg1", cat: "Geschäftsmodell", title: "Startregion", text: "Schwerpunkt zum Start ist die Region Musterstadt (Testangabe).", status: "confirmed", active: true, private: false, date: d.m3, createdAt: 1, updatedAt: 1 });
    S.studio.brand.region = "";
    await save();
    const vor = { belegt: kxMeetupBelegt(d.m3), M: kxMassnahmen(S, 8).map((m) => m.titel) };
    const f = findings().find((x) => x.id === "kx-region");
    const vb = f && lsgPlan(f).vb;
    return { vor, region: kxRegion(), f: !!f, label: vb && vb.label };
  }, { m3: day(-3) });
  expect(r.vor.belegt).toBe(false);
  expect(r.vor.M.some((t) => /Durchführung bestätigen/.test(t))).toBe(true);
  expect(r.region.ort).toBe("Musterstadt");
  expect(r.f).toBe(true);
  expect(r.label).toBe("Region übernehmen");
  await page.evaluate(() => lsgApply("kx-region"));
  await expect.poll(() => page.evaluate(() => S.studio.brand.region)).toBe("Musterstadt");
  expect(g.errors).toEqual([]);
});

test("Finanzen: ohne wiederkehrende Ausgaben „nicht erfasst“ statt 0,00 €, 12 Monate, Text für die KI ehrlich", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (d) => {
    S.fin = [{ id: "fi-t1", art: "ausgabe", betrag: 40, datum: d.m10, kat: "Software", text: "Test", plan: false, quelle: "manuell", updatedAt: 1, revs: [] }];
    await save();
    const c = finCalc();
    finSheet();
    return { fixN: c.fixN, sum: finSummary(), tile: finTile(), fix: document.getElementById("finFix").textContent, rows: document.querySelectorAll("#finMonths .finrow").length, hinweis: document.getElementById("finMonths").textContent };
  }, { m10: day(-10) });
  expect(r.fixN).toBe(0);
  expect(r.fix).toBe("nicht erfasst");
  expect(r.sum).toContain("Laufende Kosten: unbekannt");
  expect(r.sum).not.toContain("Laufende Kosten: 0,00 €");
  expect(r.tile).not.toContain("0,00 €");
  expect(r.rows).toBe(12);
  expect(r.hinweis).toContain("noch nicht erfasst");
  expect(g.errors).toEqual([]);
});

test("Finanz-Entwürfe: Nummer laut Betreff nur als unbestätigter Hinweis, Doppelung und Bezug Mahnung → Rechnung erkannt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const b = (id, titel, kategorie, ref) => ({ id, quelle: "email", ref, titel, von: "lieferant.example", kategorie, datum: day(-2), zustand: "entwurf", art: null, betrag: null, nummer: null, status: null, frist: null, erstellt: 1, updatedAt: 1, revs: [] });
  await page.evaluate(async (L) => {
    S.belege = L;
    await save();
    belegSheet();
  }, [b("be-t1", "Ihre Rechnung Nr. RE-2026-0042", "rechnung", "r1"), b("be-t2", "Rechnung RE-2026-0042", "rechnung", "r2"), b("be-t3", "Zahlungserinnerung zu Ihrer Bestellung", "mahnung", "r3")]);
  const r = await page.evaluate(() => ({
    nr: belegNummerHinweis(S.belege[0]),
    gespeichert: S.belege[0].nummer,
    h0: belegHinweise(S.belege[0]).map((h) => h.k),
    h2: belegHinweise(S.belege[2]).map((h) => h.k),
    jahr: belegNummerHinweis({ quelle: "email", titel: "Rechnung 2026", nummer: null }),
    lage: belegLage(),
  }));
  expect(r.nr).toBe("RE-2026-0042");
  expect(r.gespeichert).toBeNull(); // nie automatisch eingetragen
  expect(r.h0).toEqual(expect.arrayContaining(["nr", "dup"]));
  expect(r.h2).toContain("bezug");
  expect(r.jahr).toBeNull(); // eine Jahreszahl ist keine Rechnungsnummer
  expect(r.lage.dup).toBeGreaterThanOrEqual(2);
  await expect(page.locator(".beleghinweis").first()).toContainText("unbestätigt");
  // Einsetzen füllt nur das Feld – gespeichert wird erst mit „Als Entwurf speichern“
  await page.evaluate(() => monatAction("belEdit", "be-t1"));
  await page.click('[data-a="belNrEinsetzen"]');
  await expect(page.locator("#belNummer")).toHaveValue("RE-2026-0042");
  expect(await page.evaluate(() => S.belege[0].nummer)).toBeNull();
  expect(g.errors).toEqual([]);
});

test("Strukturierter Arbeitsauftrag: acht Abschnitte, keine vertraulichen Einträge, ausdrücklich ohne automatische Verbindung", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const t = await page.evaluate(async () => {
    S.memory.push({ id: "pv1", cat: "Finanzen", title: "Geheime Testnotiz", text: "VERTRAULICH-TEST", status: "confirmed", active: true, private: true, date: today(), createdAt: 1, updatedAt: 1 });
    await save();
    ai = { k: "auftrag", extra: "Meetup", compact: false, tasks: true, priv: true, cats: [...TC.auftrag] };
    return buildPrompt();
  });
  for (const h of ["1. AUSGANGSLAGE", "2. PROBLEM ODER FRAGE", "3. ZIEL", "4. BEKANNTE FAKTEN", "5. BEREITS GEPRÜFT", "6. FEHLENDE INFORMATIONEN", "7. GEWÜNSCHTES ERGEBNIS", "8. SICHERHEITS- UND KOSTENGRENZEN"]) expect(t).toContain(h);
  expect(t).toContain("keine automatische Verbindung");
  expect(t).not.toContain("VERTRAULICH-TEST");
  expect(t).toContain("Keine Zahlungen");
  expect(g.errors).toEqual([]);
});

test("Instagram: Rückblick nur mit Beleg; vor dem App-Start kein Registrierungsaufruf in automatischen Texten", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (d) => {
    S.studio.posts = [];
    S.studio.brand.signup = "Registrierung über vivalink.me";
    S.studio.brand.website = "vivalink.me";
    S.meetup = { date: d.m3, place: "Testort", goal: "", note: "", updatedAt: 1 };
    S.memory.push({ id: "ka1", cat: "App", title: "Kunden-App", text: "Kunden-App ist noch nicht veröffentlicht (Testangabe).", status: "confirmed", active: true, private: false, date: d.m3, createdAt: 1, updatedAt: 1 });
    const ohne = autoDrafts(S).map((x) => x.auto);
    const e = { id: "ea", date: d.m3, value: 7, status: "confirmed", src: "manual", note: "Test", updatedAt: 1 };
    const m = S.metrics.find((x) => x.key === "attend");
    if (m) m.entries.push(e);
    else S.metrics.push({ id: "m_att_t", key: "attend", name: "Teilnehmende", unit: "", dir: "up", goal: "", updatedAt: 1, entries: [e] });
    const mit = autoDrafts(S).map((x) => x.auto);
    return { ohne, mit, cta: autoCta(S.studio.brand, 0) };
  }, { m3: day(-3) });
  expect(r.ohne).not.toContain("rueckblick");
  expect(r.mit).toContain("rueckblick");
  expect(r.cta).not.toMatch(/Registrierung/);
  expect(r.cta).toContain("vivalink.me");
  expect(g.errors).toEqual([]);
});

test("Lernen: zweimal zurückgestellt → nach hinten, nicht mehr dringend; Lernstand trennt Ausführung, Ergebnis, Wirksamkeit", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    S.suggest = S.suggest || {};
    const F0 = findings();
    const f = F0.find((x) => !x.wait && x.id !== "t-od") || F0[0];
    const vor = f.score;
    S.suggest[f.id] = { until: "2000-01-01", mode: "later", at: Date.now() - 864e5 * 3, sev: f.sev, n: 2 };
    await save();
    FIND_MEMO = null;
    const g2 = findings().find((x) => x.id === f.id);
    sheet(`<h1>Lernstand</h1>${lernstandHtml()}<button data-a="close">Schließen</button>`);
    return { id: f.id, vor, nach: g2 && g2.score, zurueck: g2 && g2.zurueck, lern: g2 && g2.lern && g2.lern.text, html: document.getElementById("sheet").textContent };
  });
  expect(r.nach).toBeLessThan(r.vor);
  expect(r.zurueck).toBeTruthy();
  expect(r.lern).toBeTruthy();
  for (const h of ["Ausführung", "Ergebnis", "Wirksamkeit"]) expect(r.html).toContain(h);
  expect(g.errors).toEqual([]);
});

test("Integrität: gelöschter Eintrag ohne Nachfolger ist kein Fehler; Fehlerzustände statt „nach 24 Std. erledigt“", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    S.memory.push({ id: "del1", cat: "Ziele", title: "Alter Testeintrag", text: "x", status: "confirmed", active: false, deleted: true, private: false, date: today(), createdAt: 1, updatedAt: 1 });
    await save();
    const I = integrity();
    const alt = Date.now() - 3 * 864e5;
    const z = fehlerZustand({ codes: ["test.fehler"], last: alt, n: 3 }, Date.now());
    return { msgs: I.map((x) => x.msg || x.code).join(" | "), z: z.zustand, texte: Object.values(FEHLER_ZUSTAND).join(" | ") };
  });
  expect(r.msgs).not.toMatch(/ohne Nachfolger/);
  expect(r.z).not.toBe("aktiv");
  expect(r.texte).not.toMatch(/von selbst erledigt/);
  expect(g.errors).toEqual([]);
});

test("Wochenplan: Tag mit Meetup heißt „Termin“ statt „frei“", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  // Meetup am Sonntag dieser Woche: liegt an jedem Wochentag im Plan (vorher „in 2 Tagen“ – samstags und sonntags schon nächste Woche)
  const r = await page.evaluate(async () => {
    S.tasks = [];
    S.meetup = { date: weekBounds(0)[1], place: "Testort", goal: "", note: "", updatedAt: 1 };
    await save();
    return wochenplanText(wochenplan(S, 0, today(), null)).join("\n");
  });
  expect(r).toMatch(/Termin/);
  expect(g.errors).toEqual([]);
});

test("Texte: korrekte Einzahl/Mehrzahl, kein „Ort.“ vor „des nächsten Meetups“, Anzahlen in Protokollen bleiben lesbar", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => ({
    red: redact("1267 Tests bestanden, Kundennummer 1234567"),
    alt: zahlLesbar("[Zahl] Tests bestanden"),
    mt: lsgVorbereitet({ id: "mt-ms", why: ["Fehlt: Ort."] }, S),
  }));
  expect(r.red).toContain("1267 Tests bestanden");
  expect(r.red).not.toContain("1234567");
  expect(r.alt).toBe("alle Tests bestanden");
  expect(r.mt.fehlt).toContain("Ort des nächsten Meetups");
  expect(r.mt.fehlt).not.toContain("Ort.");
  expect(g.errors).toEqual([]);
});

test("Unschärfe: Fensterhöhe ganzzahlig (kein Halbpixel in Safari), auch nach Aufklappen; lange Fenster mit „Zurück“ haben oben „Schließen“", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    sheet(`<h1>Test</h1>${"<p>Zeile mit Text 1,45 Zeilenhöhe</p>".repeat(7)}<details><summary>Mehr</summary>${"<p>x</p>".repeat(5)}</details><div class="row"><button data-a="fin">Zurück</button></div>`);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const d = document.querySelector("#sheet > div");
    const h1 = d.getBoundingClientRect().height;
    d.querySelector("details").open = true;
    await new Promise((res) => setTimeout(res, 50));
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const h2 = d.getBoundingClientRect().height;
    return { h1, h2, bar: !!d.querySelector(".shbar"), top: d.getBoundingClientRect().top };
  });
  expect(r.h1 % 1).toBe(0);
  expect(r.h2 % 1).toBe(0);
  expect(r.top % 1).toBe(0);
  expect(r.bar).toBe(true);
  expect(g.errors).toEqual([]);
});

test("Chat: [Fakt]/[Annahme]/[Empfehlung] in KI-Antworten als ruhige Marke – Unterscheidung bleibt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const h = await page.evaluate(() => kiMarken(mdLite("[Fakt] 3 Aufgaben sind offen. [Annahme] Das reicht. [Empfehlung] Frist setzen.")));
  expect(h).not.toContain("[Fakt]");
  expect(h).toContain('class="mk mk-f">belegt<');
  expect(h).toContain('class="mk mk-a">Annahme<');
  expect(h).toContain('class="mk mk-e">Empfehlung<');
  expect(g.errors).toEqual([]);
});
