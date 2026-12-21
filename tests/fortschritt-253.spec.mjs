// 2.53: Bearbeitungsstand je Problem, Weiterbearbeitung wiederkehrender Probleme (keine identische Empfehlung Woche für
// Woche) und Verbindung mit der Arbeit des Hintergrund-Agenten (Wochen-Vorbericht beim Öffnen, Wächter-Hinweise ohne
// Doppelung). Nur künstliche, gekennzeichnete Daten (TESTSZENARIO); der Vorbericht ist nachgebildet wie von Agent 1.16.0.
import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";

async function szenario(page) {
  await open(page);
  await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const now = Date.now();
    const t = (o) => ({ prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: now, ...o });
    S.tasks = S.tasks.filter((x) => !/^ts-/.test(x.id));
    S.tasks.push(
      t({ id: "ts-ort", title: "TESTSZENARIO: Ort für das Meetup bestätigen", due: d(-2), prio: "hoch", area: "Meetup" }),
      t({ id: "ts-preis", title: "TESTSZENARIO: Preis für Mitgliedschaft festlegen", due: d(4), prio: "hoch", area: "Finanzen", decision: true, why: "Einführung geplant" }),
      t({ id: "ts-a", title: "TESTSZENARIO: Flyer drucken", due: d(3), area: "Marketing" }),
      t({ id: "ts-b", title: "TESTSZENARIO: Getränke bestellen", due: d(3), area: "Meetup" }),
    );
    const e = (id, n, v) => ({ id, date: d(n), value: v, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now });
    const set = (key, goal, entries) => {
      const m = S.metrics.find((x) => x.key === key);
      (m.goal = goal), (m.entries = entries);
    };
    set("reg_week", "20", [e("w1", -42, 14), e("w2", -35, 13), e("w3", -28, 11), e("w4", -21, 10), e("w5", -14, 9), e("w6", -7, 8), e("w7", 0, 7)]);
    set("ig_fol", "", [e("f1", -28, 310), e("f2", -14, 312), e("f3", -1, 311)]);
    S.meetup = { date: d(6), place: "", goal: "20", note: "TESTSZENARIO", updatedAt: now };
    S.suggest = Object.fromEntries(Object.entries(S.suggest || {}).filter(([k]) => !k.startsWith("pb_")));
    await save();
    FIND_MEMO = null;
    render();
  });
}
/* Vorbericht wie von Agent 1.16.0 (nur Kategorien, Zahlen, Daten – keine Titel) */
const vorbericht = (page) =>
  page.evaluate(() => {
    const d = (n) => addDays(today(), n);
    VB = {
      at: Date.now(),
      v: {
        v: 1, woche: "2026-W51", tag: today(), erstellt: Date.now() - 3600e3, zustand: "2026-W51:abc",
        tempo: { faellig7: 4, offen: 9, ueberfaellig: 1, einschaetzung: "angespannt" },
        fristen: { hoch7: 2, geballt: false, ballung: [{ datum: d(3), n: 2, hoch: 0, kategorien: ["marketing", "meetup"] }] },
        trend: { richtung: "fallend", stand: d(0), werte: {}, warnungen: [{ kennzahl: "registrierungenEcht", wert: 7 }] },
        massnahmen: { wirksam: 0, unwirksam: 0, offen: 1, ohneBewertung: 0, ueberpruefen: false },
        marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 0, veroeffentlicht30: 2, luecke: true },
        meetup: { datum: d(6), tage: 6, ortBekannt: false, ohneOrt: true },
        aktualitaet: { kennzahlen: d(0), kennzahlenTage: 0, veraltet: [] },
        aussagen: [{ art: "fakt", thema: "tempo", t: "4 Frist(en) in den nächsten 7 Tagen, 9 offene und 1 überfällige Aufgabe(n)." }, { art: "schluss", thema: "tempo", t: "Tempo: angespannt (Regel …)." }],
      },
    };
  });

test("Bearbeitungsstand je Problem: Stufe, was fehlt, wer handelt, nächste Prüfung – sichtbar im Paket", async ({ page }) => {
  await szenario(page);
  const P = await page.evaluate(() => arbeitspakete().map((p) => ({ id: p.id, metric: p.metric, stand: p.stand, text: p.stand && pbStandText(p.stand) })));
  const reg = P.find((p) => p.metric === "reg_week");
  expect(reg.stand.stufe).toBe("neu");
  expect(reg.stand.naechste).toBeTruthy();
  expect(reg.stand.entscheidung.length).toBeGreaterThan(0);
  expect(reg.text).toMatch(/neu erkannt/);
  expect(reg.text).toMatch(/nächste Prüfung/);
  for (const p of P) expect(p.stand, p.id).toBeTruthy();
  await page.click('#pakete [data-a="pakete"]');
  await page.evaluate(() => document.querySelectorAll("#sheet details.ap").forEach((x) => (x.open = true)));
  await expect(page.locator('#sheet .ap [data-ap="stand"]').first()).toContainText("Bearbeitungsstand");
});

test("Wiederkehrendes Problem: nach 2 Wochen ohne Umsetzung keine identische Empfehlung, sondern nächste Option; Übernehmen nutzt sie", async ({ page }) => {
  await szenario(page);
  const r = await page.evaluate(async () => {
    const vorher = arbeitspakete().find((p) => p.metric === "reg_week");
    const k = "pb_m-reg_week";
    // Woche 1: erster Merker beim Ansehen
    pbMerken(arbeitspakete(), S);
    const n1 = S.suggest[k].n;
    // gleiche Woche erneut: nicht weiterzählen
    pbMerken(arbeitspakete(), S);
    const n1b = S.suggest[k].n;
    // eine Woche später (Merker aus der Vorwoche)
    S.suggest[k].until = addDays(pbWoche(), -7);
    pbMerken(arbeitspakete(), S);
    const n2 = S.suggest[k].n;
    const nach = arbeitspakete().find((p) => p.metric === "reg_week");
    return { vorher: vorher.empfehlung.t, optionen: vorher.optionen.map((o) => o.t), n1, n1b, n2, nach: { t: nach.empfehlung.t, warum: nach.empfehlung.warum, weiter: nach.weiter, stufe: nach.stand.stufe, mIdx: nach.mIdx, wer: nach.wer.map((w) => w.s) } };
  });
  expect([r.n1, r.n1b, r.n2]).toEqual([1, 1, 2]);
  expect(r.nach.weiter).toMatchObject({ wochen: 2, vorher: r.vorher });
  expect(r.nach.stufe).toBe("wieder");
  expect(r.nach.wer.join(" ")).toMatch(/Hindernis benennen/);
  if (r.optionen.length > 1) {
    expect(r.nach.t).not.toBe(r.vorher);
    expect(r.optionen).toContain(r.nach.t);
    expect(r.nach.warum).toMatch(/nicht noch einmal empfohlen/);
    // Übernehmen legt die neue Option an (nicht die alte Empfehlung)
    const titel = await page.evaluate(async () => {
      const p = arbeitspakete().find((x) => x.metric === "reg_week");
      await paketUebernehmen(p.id);
      return liveTasks().filter((x) => x.measure && x.measure.metric === "reg_week" && !x.done).map((x) => x.title);
    });
    expect(titel.some((t) => t.includes(r.nach.t.slice(0, 30)))).toBe(true);
    // Fortschritt: übernommenes Problem verliert seinen Merker
    const m = await page.evaluate(() => {
      pbMerken(arbeitspakete(), S);
      return S.suggest["pb_m-reg_week"] || null;
    });
    expect(m).toBeNull();
  } else {
    expect(r.nach.t).toBe("Hindernis klären oder bewusst zurückstellen");
  }
});

test("Wochen-Vorbericht des Agenten: Karte auf der Startseite, mit dem heutigen Stand verbunden, ohne Doppelung", async ({ page }) => {
  await szenario(page);
  await vorbericht(page);
  await page.evaluate(() => render());
  await expect(page.locator("#vorbericht")).toBeVisible();
  await expect(page.locator("#vorbericht")).toContainText("Wochen-Vorbericht des Agenten");
  const R = await page.evaluate(() => vorberichtVerbinden(VB.v));
  const by = (th) => R.find((r) => r.thema === th);
  // Fristen-Ballung: lokale Titel (nur auf dem Gerät)
  expect(by("fristen").lokal).toMatch(/Flyer drucken/);
  expect(by("fristen").stand).toBe("offen");
  // Meetup ohne Ort: schon im Arbeitspaket (mit vorhandener Ort-Aufgabe verknüpft)
  expect(by("meetup").stand).toBe("im Paket");
  expect(by("meetup").lokal).toMatch(/Ort für das Meetup bestätigen/);
  // Trend: Arbeitspaket zur Kennzahl
  expect(by("trend").stand).toBe("im Paket");
  // Marketing-Lücke: offen, nächster Schritt aus der Marketing-Woche
  expect(by("marketing").stand).toBe("offen");
  // Tempo: Vergleich mit jetzt
  expect(by("tempo").lokal).toMatch(/Jetzt in der App: \d+ überfällig/);
  // Öffnen zeigt die Punkte; danach verschwindet die Karte (gelesen), bleibt im Paket-Fenster
  await page.click('#vorbericht [data-a="vorbericht"]');
  await expect(page.locator("#sheet #vbInhalt")).toBeVisible();
  await expect(page.locator('#sheet li[data-vb="meetup"]')).toContainText("schon im Arbeitspaket");
  await page.click('#sheet button[data-a="close"]');
  await page.evaluate(() => render());
  await expect(page.locator("#vorbericht")).toHaveCount(0);
  await page.click('#pakete [data-a="pakete"]');
  await expect(page.locator("#apVorbericht #vbInhalt")).toBeVisible();
  // Was sich inzwischen erledigt hat, wird als erledigt erkannt
  const R2 = await page.evaluate(async () => {
    S.meetup.place = "TESTSZENARIO-Ort";
    S.tasks.find((x) => x.id === "ts-a").done = true;
    S.tasks.find((x) => x.id === "ts-b").done = true;
    FIND_MEMO = null;
    return vorberichtVerbinden(VB.v);
  });
  expect(R2.find((r) => r.thema === "meetup").stand).toBe("erledigt");
  expect(R2.find((r) => r.thema === "fristen").stand).toBe("erledigt");
});

test("Veralteter Vorbericht (älter als 8 Tage) erscheint nicht auf der Startseite; ohne Vorbericht keine Karte", async ({ page }) => {
  await szenario(page);
  await expect(page.locator("#vorbericht")).toHaveCount(0);
  await vorbericht(page);
  await page.evaluate(() => {
    VB.v.tag = addDays(today(), -9);
    render();
  });
  await expect(page.locator("#vorbericht")).toHaveCount(0);
});

test("Wächter-Hinweis des Agenten wird dem passenden Paket zugeordnet (derselbe Vorgang, nicht doppelt)", async ({ page }) => {
  await szenario(page);
  const r = await page.evaluate(() => {
    AGENT.items = [
      { id: "a1", status: "offen", idem: "wache:kennzahlen_veraltet", titel: "Kennzahlen veraltet: Stand 2026-12-01 (vor 17 Tagen)", sev: 1 },
      { id: "a2", status: "offen", idem: "web_x", titel: "Etwas anderes", sev: 1 },
    ];
    const P = arbeitspakete();
    return P.filter((p) => p.agent).map((p) => ({ metric: p.metric, agent: p.agent.map((a) => a.id) }));
  });
  expect(r.length).toBe(1);
  expect(r[0].agent).toEqual(["a1"]);
  expect(r[0].metric).toBeTruthy();
  await page.click('#pakete [data-a="pakete"]');
  await page.evaluate(() => document.querySelectorAll("#sheet details.ap").forEach((x) => (x.open = true)));
  await expect(page.locator('#sheet [data-ap="agent"]')).toContainText("derselbe Vorgang");
  await page.evaluate(() => (AGENT.items = []));
});

test("Entlastung: Vorbericht zählt als vorbereitet (einmal), nie als erledigt", async ({ page }) => {
  await szenario(page);
  const r = await page.evaluate(() => {
    const ohne = entlastungGeschaeft(S, 7, Date.now()).Z;
    VB = { at: Date.now(), v: { tag: today(), erstellt: Date.now() - 3600e3, zustand: "x" } };
    const mit = entlastungGeschaeft(S, 7, Date.now()).Z;
    VB = { v: null, at: 0 };
    return { ohne, mit };
  });
  expect(r.mit.vorbereitet).toBe(r.ohne.vorbereitet + 1);
  expect(r.mit.erledigt).toBe(r.ohne.erledigt);
});
