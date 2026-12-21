// 2.53 Geschäftsszenarien (Auftrag Abschnitt 7): das 2.51-Szenario erneut und neue Lagen – sehr wenige Registrierungen,
// stagnierende Reichweite, fehlende Meetup-Anmeldungen, nahe Entscheidungen, fehlende Informationen, widersprüchliche
// Daten, gescheitertes Marketing, kein tatsächlicher Geschäftsbetrieb. Nur künstliche, gekennzeichnete Daten
// (TESTSZENARIO); fremde Adressen gesperrt (guard). Geprüft wird: nichts erfunden, fehlende Daten ≠ 0, Prämisse einer
// Frage wird geprüft, Widersprüche werden genannt, Entscheidungen bleiben beim Gründer, Registrierungen der neuen App
// werden nie mit Meetup- oder früheren Forms-Anmeldungen vermischt.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

async function szenario(page, cfg = {}) {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (cfg) => {
    const d = (n) => addDays(today(), n);
    const now = Date.now();
    const t = (o) => ({ prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: now, ...o });
    const e = (id, n, v) => ({ id, date: d(n), value: v, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now });
    const set = (key, goal, vals, step = 7) => {
      const m = S.metrics.find((x) => x.key === key);
      m.goal = goal;
      m.entries = vals.map((v, i) => e(key + i, -(vals.length - 1 - i) * step, v));
    };
    if (cfg.reg) set("reg_week", cfg.ziel || "", cfg.reg);
    if (cfg.fol) set("ig_fol", "", cfg.fol, 14);
    if (cfg.reach) set("ig_reach", "", cfg.reach);
    if (cfg.total) set("reg_total", "", cfg.total);
    if (cfg.hist) set("reg_hist", "", cfg.hist, 30);
    if (cfg.meetup) {
      S.meetup = { date: d(cfg.meetup.tage), place: cfg.meetup.ort || "", goal: "20", note: "TESTSZENARIO", updatedAt: now };
      if (cfg.meetup.anm) set("signups", "20", cfg.meetup.anm, 2);
    }
    for (const x of cfg.tasks || []) S.tasks.push(t({ ...x, title: "TESTSZENARIO: " + x.title, due: x.due == null ? "" : d(x.due) }));
    await save();
    FIND_MEMO = null;
    render();
    const P = arbeitspakete();
    const frage = async (q) => (await localAnswer({ id: "ts-chat", title: "t" }, q)).blocks.map((b) => b.k + ": " + (b.t || "")).join("\n");
    const L = kennzahlenLage();
    return {
      pakete: P.map((p) => ({ id: p.id, titel: p.titel, metric: p.metric || null, wer: (p.wer || []).map((w) => w.art), empf: (p.empfehlung && p.empfehlung.t) || "" })),
      bew: Object.fromEntries(L.bewertungen.map((b) => [b.key, { st: b.st, aussagen: b.aussagen.map((a) => a.art + ": " + a.t).join("\n"), dq: b.datenqualitaet, ist: b.ist }])),
      warum: await frage("Warum sinken die Anmeldungen?"),
      wieviel: await frage("Wie viele Registrierungen haben wir?"),
    };
  }, cfg);
  return { ...r, g };
}
const ohneErfindung = (r) => {
  for (const txt of [r.warum, r.wieviel]) {
    expect(txt).not.toMatch(/undefined|NaN|\[object Object\]/);
  }
  expect(r.g.external).toEqual([]);
  expect(r.g.errors).toEqual([]);
};

test("2.51-Szenario erneut: sinkende Registrierungen, stagnierende Follower, Meetup ohne Ort, nahe Preisentscheidung – ein Paket je Problem, Entscheidung vorne", async ({ page }) => {
  const r = await szenario(page, {
    reg: [14, 13, 11, 10, 9, 8, 7],
    ziel: "20",
    fol: [310, 312, 311],
    meetup: { tage: 6 },
    tasks: [
      { id: "ts-ort", title: "Ort bestätigen", due: -2, prio: "hoch", area: "Meetup" },
      { id: "ts-preis", title: "Preis festlegen", due: 4, prio: "hoch", area: "Finanzen", decision: true },
    ],
  });
  ohneErfindung(r);
  expect(r.pakete.filter((p) => p.metric === "reg_week")).toHaveLength(1);
  expect(r.pakete.slice(0, 3).map((p) => p.id)).toContain("ap-dec-ts-preis");
  expect(r.pakete.find((p) => p.id === "ap-dec-ts-preis").wer).toContain("gruender");
  expect(r.bew.reg_week.st).toBe("kritisch");
  // echter Rückgang: keine Korrektur der Prämisse
  expect(r.warum).not.toMatch(/Rückgang ist in den Daten nicht erkennbar/);
  expect(r.warum).toMatch(/Mögliche Ursachen: Neue Registrierungen pro Woche/);
});

test("Sehr wenige Registrierungen (0–2 pro Woche): Abstand zum Ziel statt erfundenem Rückgang; kleine Schwankungen sind kein Trend", async ({ page }) => {
  const r = await szenario(page, { reg: [2, 1, 1, 0, 1, 0, 1], ziel: "20" });
  ohneErfindung(r);
  expect(r.pakete[0].titel).toMatch(/95 % unter dem Ziel/);
  expect(r.warum).toMatch(/stagniert „Neue Registrierungen pro Woche“[^\n]*Rückgang ist in den Daten nicht erkennbar/);
  expect(r.warum).toMatch(/Abstand zum Ziel \(-95 %\)/);
  expect(r.warum).toMatch(/Ziel liegt über dem, was bisher je erreicht wurde/);
  expect(r.bew.reg_week.aussagen).not.toMatch(/deutliche Veränderung/);
});

test("Stagnierende Reichweite und Registrierungen (9 ↔ 10): kein „deutlicher“ Rückgang aus einer Einheit; Stagnation als Beleg", async ({ page }) => {
  const r = await szenario(page, { reg: [9, 10, 9, 10, 9, 10, 9], ziel: "15", reach: [800, 805, 798, 802, 801, 799, 800] });
  ohneErfindung(r);
  expect(r.bew.reg_week.aussagen).not.toMatch(/deutliche Veränderung in 7 Tagen/);
  expect(r.warum).toMatch(/stagniert „Neue Registrierungen pro Woche“/);
  expect(r.warum).toMatch(/Instagram-Reichweite stagniert/);
  // Zusammenhang wird nie als Ursache behauptet
  expect(r.warum).not.toMatch(/(ist|sind) die Ursache/);
});

test("Fehlende Meetup-Anmeldungen kurz vor dem Termin: eigenes Paket vorne; Meetup-Anmeldungen sind keine Registrierungen der neuen App", async ({ page }) => {
  const r = await szenario(page, { meetup: { tage: 5, ort: "Testort", anm: [0, 0, 1] } });
  ohneErfindung(r);
  expect(r.pakete[0].id).toBe("ap-mt-pace");
  expect(r.wieviel).toMatch(/Für Registrierungen in der neuen App liegt kein Wert vor \(keine Daten, nicht 0\)/);
  expect(r.wieviel).toMatch(/Meetup-Anmeldungen und frühere Forms-Anmeldungen sind keine Registrierungen der neuen App/);
  expect(r.warum).toMatch(/kein aktueller Wert vor[^\n]*fehlende Daten sind kein Rückgang/);
});

test("Nahe Entscheidungen: beide Entscheidungen vorne, nach Frist; Vorbereitung durch die App, Entscheidung beim Gründer", async ({ page }) => {
  const r = await szenario(page, {
    tasks: [
      { id: "ts-e2", title: "Ticketpreis festlegen", due: 3, prio: "hoch", area: "Finanzen", decision: true },
      { id: "ts-e1", title: "Location-Vertrag verlängern", due: 2, prio: "hoch", decision: true },
    ],
  });
  ohneErfindung(r);
  expect(r.pakete.slice(0, 2).map((p) => p.id).sort()).toEqual(["ap-dec-ts-e1", "ap-dec-ts-e2"]);
  for (const p of r.pakete.slice(0, 2)) {
    expect(p.wer).toContain("gruender");
    expect(p.wer).not.toEqual(["autonom"]);
  }
});

test("Fehlende Informationen: keine Kennzahlen, kein Meetup – Fehlendes wird benannt, nichts als 0 oder Rückgang gewertet", async ({ page }) => {
  const r = await szenario(page, {});
  ohneErfindung(r);
  expect(r.warum).toMatch(/Für „Neue Registrierungen pro Woche“ liegt kein aktueller Wert vor/);
  expect(r.warum).not.toMatch(/Mögliche Ursachen/);
  expect(r.pakete.map((p) => p.id)).toEqual(expect.arrayContaining(["ap-m-nv", "ap-mt-no"]));
  expect(r.bew.reg_week ? r.bew.reg_week.ist : null).toBeNull();
});

test("Widersprüchliche Daten: sinkende Gesamtzahl wird als Widerspruch genannt und mindert die Datenqualität; Frage mit falscher Prämisse wird korrigiert", async ({ page }) => {
  const r = await szenario(page, { reg: [10, 11, 12], ziel: "20", total: [50, 48, 45] });
  ohneErfindung(r);
  expect(r.wieviel).toMatch(/WIDERSPRUCH bei Gesamtzahl der Registrierungen: Die Gesamtzahl sinkt \(50 [^)]*→ 48/);
  expect(r.bew.reg_total.dq).not.toBe("gut");
  expect(r.warum).toMatch(/steigt „Neue Registrierungen pro Woche“[^\n]*Rückgang ist in den Daten nicht erkennbar/);
});

test("Gescheitertes Marketing: als unwirksam bewertete Marketing-Maßnahme wird nicht erneut empfohlen; der Stand nennt sie", async ({ page }) => {
  const r0 = await szenario(page, { reg: [9, 9, 8, 8, 7, 7, 6], ziel: "15" });
  const r = await page.evaluate(async () => {
    const p0 = arbeitspakete().find((p) => p.metric === "reg_week");
    const erste = p0.optionen[0].t;
    S.tasks.push({ id: "ts-mk", title: erste, prio: "mittel", area: "Marketing", due: "", after: "", done: true, updatedAt: Date.now(), measure: { finding: p0.fid, metric: "reg_week", baseline: 9, start: addDays(today(), -40), checkAt: addDays(today(), -20), outcome: "nicht-wirksam" } });
    await save();
    FIND_MEMO = null;
    const p1 = arbeitspakete().find((p) => p.metric === "reg_week");
    return { erste, n: p0.optionen.length, empf: p1.empfehlung.t, stand: pbStandText(p1.stand), gemieden: p1.gemieden || [] };
  });
  ohneErfindung(r0);
  expect(r.empf).not.toBe(r.erste);
  expect(r.stand).toContain("unwirksam war: " + r.erste.slice(0, 20));
});

test("Kein tatsächlicher Geschäftsbetrieb: leere App erfindet keine Zahlen, Registrierungen oder Ursachen; frühere Forms-Anmeldungen zählen nie als App-Registrierungen", async ({ page }) => {
  const r = await szenario(page, { hist: [120, 140] });
  ohneErfindung(r);
  // historische Zahlen der früheren Plattform bleiben getrennt: nicht als Registrierungen der neuen App
  expect(r.wieviel).toMatch(/Für Registrierungen in der neuen App liegt kein Wert vor/);
  expect(r.wieviel).not.toMatch(/Neue Registrierungen pro Woche: \d|Gesamtzahl der Registrierungen: \d/);
  const bestand = await page.evaluate(() => ({ reg_total: cur(S.metrics.find((m) => m.key === "reg_total")), reg_week: cur(S.metrics.find((m) => m.key === "reg_week")) }));
  expect(bestand).toEqual({ reg_total: null, reg_week: null });
  expect(r.pakete.some((p) => /Registrierungen pro Woche: \d+ %/.test(p.titel))).toBe(false);
});
