// 2.56 Auftrag Abschnitt 8: verbleibende Schritte des Gründers in sechs Gruppen. Interne und vermeidbare Schritte entfallen;
// „Paket übernehmen“ und „Ergebnis bewerten“ sind eine gebündelte Freigabe, die Prüfung rechnet die App selbst. Verschiedene
// Entscheidungen werden nie zusammengelegt. Gemessen wird vorher (Zählweise 2.55, unverändert) gegen nachher auf denselben
// gekennzeichneten TESTSZENARIO-Szenarien wie tests/szenarien-255.spec.mjs. Nur künstliche Daten; fremde Adressen gesperrt.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

const SZ = {
  null_reg: { kz: { reg_week: { ziel: "20", w: [0, 0, 0, 0] } } },
  keine_kunden: { kz: { customers: { ziel: "10", w: [0, 0, 0], step: 14 }, active_users: { w: [0, 0], step: 14 } } },
  meetup_leer: { meetup: { tage: 8, ort: "TESTSZENARIO-Ort", ziel: "20" }, kz: { signups: { ziel: "20", w: [0, 0, 0], step: 2 } } },
  reichweite: { kz: { ig_reach: { w: [800, 805, 798, 802, 801, 799, 800] }, ig_fol: { w: [310, 311, 310], step: 14 } } },
  wirkungslos: { kz: { reg_week: { ziel: "15", w: [9, 9, 8, 8, 7, 7, 6] } } },
  fehlend: {},
  widerspruch: { kz: { reg_total: { w: [50, 48, 45] }, signups: { w: [5], step: 1, ende: -3 }, attend: { w: [9], step: 1, ende: -3 } } },
  veraltet: { kz: { reg_week: { ziel: "20", w: [6, 7, 5], ende: -30 } }, mem: [{ id: "ts-mem-alt", title: "Plan Frühjahr", text: "Geplant: Start der Kampagne am 01.10.2026 in der Startregion" }] },
  mehrere: { kz: { reg_week: { ziel: "20", w: [14, 13, 11, 10, 9, 8, 7] }, ig_fol: { w: [310, 312, 311], step: 14 } }, meetup: { tage: 6 }, tasks: [{ id: "ts-preis", title: "Preis festlegen", due: 4, prio: "hoch", area: "Finanzen", decision: true }] },
  entscheidung: { tasks: [{ id: "ts-e1", title: "Location-Vertrag verlängern", due: 2, prio: "hoch", decision: true }] },
  abgeschlossen: { kz: { reg_week: { ziel: "10", w: [8, 10, 12, 13] } }, tasks: [{ id: "ts-alt", title: "Instagram-Beitrag zum Meetup", due: -10, done: true, area: "Marketing" }] },
  forms: { kz: { reg_hist: { w: [120, 140], step: 30 } } },
};

// Fester Messtag (ab 2.62): Die Zahlen wurden an einem Tag ab dem 20. gemessen. Ab dann meldet die App den fehlenden
// Instagram-Plan für den Folgemonat (Hinweis „ig-plan“, js/rules.js). Ohne festes Datum scheiterte der Test vom 1. bis 19.
const MESSTAG = new Date("2026-12-23T10:00:00");

async function lauf(page, cfg = {}) {
  const g = await guard(page);
  await page.clock.setFixedTime(MESSTAG);
  await open(page);
  const r = await page.evaluate(async (cfg) => {
    const d = (n) => addDays(today(), n);
    const now = Date.now();
    const t = (o) => ({ prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: now, ...o });
    const e = (id, n, v, st = "confirmed") => ({ id, date: d(n), value: v, status: st, src: "manuell", note: "TESTSZENARIO", updatedAt: now });
    const set = (key, goal, vals, step = 7, ende = 0) => {
      const m = S.metrics.find((x) => x.key === key);
      m.goal = goal;
      m.entries = vals.map((v, i) => e(key + i, ende - (vals.length - 1 - i) * step, v));
    };
    for (const [k, c] of Object.entries(cfg.kz || {})) set(k, c.ziel || "", c.w, c.step || 7, c.ende || 0);
    if (cfg.meetup) S.meetup = { date: d(cfg.meetup.tage), place: cfg.meetup.ort || "", goal: cfg.meetup.ziel || "", note: "TESTSZENARIO", updatedAt: now };
    for (const x of cfg.tasks || []) S.tasks.push(t({ ...x, title: "TESTSZENARIO: " + x.title, due: x.due == null ? "" : d(x.due) }));
    for (const x of cfg.mem || []) S.memory.push({ id: x.id, cat: x.cat || "Strategie", title: "TESTSZENARIO: " + x.title, text: x.text, status: "confirmed", active: true, date: d(-60), createdAt: now - 60 * 864e5, updatedAt: now - 60 * 864e5 });
    await save();
    FIND_MEMO = null;
    render();
    const P = arbeitspakete();
    const V = erSchritteVergleich(P);
    const G = erSchritteGesamtNeu(P);
    return {
      V,
      alle: G.alle.map((x) => ({ s: x.s, g: x.g, warum: x.warum, key: x.key })),
      pakete: P.map((p) => ({ id: p.id, task: !!p.task, alt: p.mensch.liste, neu: p.verbleibend.schritte.map((x) => ({ s: x.s, g: x.g })) })),
    };
  }, cfg);
  return { ...r, g };
}

// Gemessene Werte (2.55-Zählweise → 2.56) je Szenario; Dokumentation in docs/GESCHAEFT-PLAN.md Abschnitt 7.
const ERWARTET = {
  null_reg: [13, 8, { entscheidung: 0, freigabe: 6, info: 1, blockiert: 1, intern: 5, vermeidbar: 0 }],
  keine_kunden: [13, 8, { entscheidung: 0, freigabe: 6, info: 1, blockiert: 1, intern: 5, vermeidbar: 0 }],
  meetup_leer: [12, 7, { entscheidung: 0, freigabe: 6, info: 1, blockiert: 0, intern: 5, vermeidbar: 0 }],
  reichweite: [13, 8, { entscheidung: 0, freigabe: 6, info: 1, blockiert: 1, intern: 5, vermeidbar: 0 }],
  wirkungslos: [13, 8, { entscheidung: 0, freigabe: 6, info: 1, blockiert: 1, intern: 5, vermeidbar: 0 }],
  fehlend: [13, 8, { entscheidung: 0, freigabe: 6, info: 1, blockiert: 1, intern: 5, vermeidbar: 0 }],
  widerspruch: [13, 8, { entscheidung: 0, freigabe: 6, info: 1, blockiert: 1, intern: 5, vermeidbar: 0 }],
  veraltet: [13, 8, { entscheidung: 0, freigabe: 5, info: 2, blockiert: 1, intern: 5, vermeidbar: 0 }],
  mehrere: [14, 10, { entscheidung: 1, freigabe: 6, info: 2, blockiert: 1, intern: 4, vermeidbar: 0 }],
  entscheidung: [13, 8, { entscheidung: 1, freigabe: 5, info: 1, blockiert: 1, intern: 4, vermeidbar: 0 }],
  abgeschlossen: [13, 8, { entscheidung: 0, freigabe: 6, info: 1, blockiert: 1, intern: 5, vermeidbar: 0 }],
  forms: [13, 8, { entscheidung: 0, freigabe: 6, info: 1, blockiert: 1, intern: 5, vermeidbar: 0 }],
};

const pruefeGrundregeln = (r) => {
  expect(r.g.external).toEqual([]);
  expect(r.g.errors).toEqual([]);
  const G = ["entscheidung", "freigabe", "info", "blockiert", "intern", "vermeidbar"];
  for (const x of r.alle) {
    expect(G).toContain(x.g); // genau eine der sechs Gruppen
    expect(x.warum.length).toBeGreaterThan(10); // jeder Schritt sagt, warum er bleibt oder entfällt
    expect(x.s).not.toMatch(/undefined|NaN|null|\[object Object\]/);
  }
  expect(r.V.nachher).toBeLessThanOrEqual(r.V.vorher);
  expect(Object.values(r.V.gruppen).reduce((a, b) => a + b, 0)).toBe(r.alle.length);
  // interne und vermeidbare Schritte zählen nie
  expect(r.V.gruppenZaehlt.intern).toBe(0);
  expect(r.V.gruppenZaehlt.vermeidbar).toBe(0);
  expect(r.V.nachher).toBe(r.alle.filter((x) => x.g !== "intern" && x.g !== "vermeidbar").length);
  for (const p of r.pakete) {
    // „Paket übernehmen“ und „Ergebnis bewerten“ nie mehr als zwei Pflichtschritte
    expect(p.neu.filter((x) => /Paket übernehmen/.test(x.s))).toHaveLength(p.alt.some((s) => /^Paket übernehmen/.test(s)) ? 1 : 0);
    expect(p.neu.some((x) => /^Ergebnis am .* bewerten/.test(x.s))).toBe(false);
    // Entscheidungen bleiben eigene Schritte, nie mit der Freigabe oder der Außenwirkung gebündelt
    if (p.task) {
      expect(p.neu.filter((x) => x.g === "entscheidung" && /^Entscheiden/.test(x.s))).toHaveLength(1);
      expect(p.neu.find((x) => /Paket übernehmen/.test(x.s))?.g ?? "freigabe").toBe("freigabe");
    }
    const aussen = p.neu.find((x) => /veröffentlichen\/versenden/.test(x.s));
    if (aussen) expect(aussen.g).toBe("freigabe");
  }
};

for (const [name, cfg] of Object.entries(SZ)) {
  test("TESTSZENARIO " + name + ": sechs Gruppen, nachher ≤ vorher, gemessene Zahlen", async ({ page }) => {
    const r = await lauf(page, cfg);
    pruefeGrundregeln(r);
    if (process.env.SCHRITTE_DETAIL) console.log("DETAIL " + name + " " + JSON.stringify(r.alle.map((x) => x.g + " | " + x.s)));
    console.log("MESSUNG " + name + " " + JSON.stringify({ vorher: r.V.vorher, nachher: r.V.nachher, gruppen: r.V.gruppen, jePaket: r.V.jePaket }));
    {
      expect({ vorher: r.V.vorher, nachher: r.V.nachher }).toEqual({ vorher: ERWARTET[name][0], nachher: ERWARTET[name][1] });
      expect(r.V.gruppen).toEqual(ERWARTET[name][2]);
    }
  });
}

test("Vermeidbar: Ort durch vorhandene Aufgabe abgedeckt und Ausgangswert schon in der Kennzahl-Rückfrage – beides entfällt, nichts doppelt gefragt", async ({ page }) => {
  const r = await lauf(page, { meetup: { tage: 6, ziel: "20" }, tasks: [{ id: "ts-ort", title: "Ort für das Meetup anfragen", due: 3, area: "Meetup" }] });
  pruefeGrundregeln(r);
  console.log("MESSUNG ort_aufgabe " + JSON.stringify({ vorher: r.V.vorher, nachher: r.V.nachher, gruppen: r.V.gruppen }));
  expect([r.V.vorher, r.V.nachher, r.V.gruppen]).toEqual([15, 9, { entscheidung: 0, freigabe: 5, info: 2, blockiert: 2, intern: 4, vermeidbar: 2 }]);
  const v = r.alle.filter((x) => x.g === "vermeidbar");
  expect(v.map((x) => x.s).join("\n")).toMatch(/„Ort“ nicht gesondert erfragt – die Aufgabe „TESTSZENARIO: Ort für das Meetup anfragen“ deckt ihn ab/);
  expect(v.map((x) => x.s).join("\n")).toMatch(/Ausgangswert für „Meetup-Anmeldungen“ eintragen/);
  // die vorhandene Ort-Aufgabe ist Arbeit außerhalb der App (blockiert), keine Entscheidung
  expect(r.alle.find((x) => /Vorhandene Aufgabe „TESTSZENARIO: Ort/.test(x.s)).g).toBe("blockiert");
  // die Rückfrage „Meetup-Angaben“ fragt nicht mehr nach dem Ort
  const info = r.alle.filter((x) => x.g === "info").map((x) => x.s);
  expect(info.join("\n")).not.toMatch(/Meetup-Angaben ergänzen: [^\n]*\bOrt\b/);
  expect(r.V.gruppen.vermeidbar).toBeGreaterThanOrEqual(2);
  expect(r.V.nachher).toBeLessThan(r.V.vorher);
});

test("Intern: mit verbundenem Hintergrund-Agenten (Auftragswarteschlange) wird die Recherche selbst vergeben – ohne neue Berechtigung, nichts gesendet", async ({ page }) => {
  const r0 = await lauf(page, SZ.null_reg);
  expect(r0.alle.find((x) => /Rechercheauftrag weitergeben/.test(x.s)).g).toBe("blockiert");
  const r = await page.evaluate(() => {
    const vorher = JSON.stringify(typeof GRANTABLE !== "undefined" ? GRANTABLE : null);
    window.VL_AGENT_URL = "https://agent.example.invalid";
    AGENT = { ...AGENT, status: { version: "1.18.0", auftraege: { offen: 0 } } };
    FIND_MEMO = null;
    const P = arbeitspakete();
    const G = erSchritteGesamtNeu(P);
    const out = { alle: G.alle.map((x) => ({ s: x.s, g: x.g })), grant: JSON.stringify(typeof GRANTABLE !== "undefined" ? GRANTABLE : null) === vorher };
    window.VL_AGENT_URL = "";
    AGENT = { ...AGENT, status: null };
    return out;
  });
  expect(r.grant).toBe(true);
  const rech = r.alle.find((x) => /^Recherche: der Hintergrund-Agent vergibt sie selbst/.test(x.s));
  expect(rech.g).toBe("intern");
  expect(r.alle.some((x) => /Rechercheauftrag weitergeben/.test(x.s))).toBe(false);
  expect(r0.g.external).toEqual([]);
});

test("Entscheidungen: jede Entscheidung bleibt ein eigener Schritt; dieselbe Entscheidung zählt über alle Pakete einmal; zwei Entscheidungen werden nie zusammengelegt", async ({ page }) => {
  const r = await lauf(page, {
    tasks: [
      { id: "ts-e1", title: "Location-Vertrag verlängern", due: 2, prio: "hoch", decision: true },
      { id: "ts-e2", title: "Preis festlegen", due: 5, prio: "hoch", area: "Finanzen", decision: true },
    ],
  });
  pruefeGrundregeln(r);
  const ent = r.alle.filter((x) => x.g === "entscheidung");
  expect(ent.map((x) => x.key).sort()).toEqual(["entscheidung:ts-e1", "entscheidung:ts-e2"]);
  expect(r.V.gruppen.entscheidung).toBe(2);
  // Übernehmen (Freigabe) und Entscheiden (Entscheidung) sind getrennte Schritte
  const p1 = r.pakete.find((p) => p.id === "ap-dec-ts-e1");
  expect(p1.neu.map((x) => x.g)).toEqual(["freigabe", "entscheidung"]);
});

test("Anzeige im bestehenden Arbeitspakete-Fenster: Gruppe je Schritt, Zahl je Gruppe, vorher/nachher, entfallene Schritte und „Warum gefragt“", async ({ page }) => {
  const r = await lauf(page, { meetup: { tage: 6, ziel: "20" }, tasks: [{ id: "ts-ort", title: "Ort für das Meetup anfragen", due: 3, area: "Meetup" }] });
  await page.click('#pakete [data-a="pakete"]');
  await page.evaluate(() => document.querySelectorAll("#sheet details.ap").forEach((x) => (x.open = true)));
  const s = page.locator("#apSchritte");
  await expect(s).toContainText("Vorher (Zählweise 2.55): " + r.V.vorher);
  for (const g of ["entscheidung", "freigabe", "info", "blockiert", "intern", "vermeidbar"]) await expect(s.locator('[data-er-gruppe="' + g + '"]')).toHaveCount(1);
  await expect(s.locator('[data-er-gruppe="vermeidbar"]')).toContainText(String(r.V.gruppen.vermeidbar));
  await expect(page.locator('#sheet [data-ap="mensch"] li[data-gruppe]').first()).toBeVisible();
  await expect(page.locator('#sheet [data-ap="mensch"]', { hasText: "Entfällt für dich" }).first()).toBeAttached();
  await expect(page.locator('#sheet li[data-gruppe="vermeidbar"] .er-gruppe').first()).toHaveText("vermeidbarer manueller Arbeitsschritt");
  await expect(page.locator("#sheet .er-warum").first()).toContainText("Warum gefragt:");
  expect(r.g.external).toEqual([]);
});
