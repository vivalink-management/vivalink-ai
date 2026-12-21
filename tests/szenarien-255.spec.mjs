// 2.55 Geschäftsszenarien (Auftrag Abschnitt B/E): vollständige Arbeitspakete mit FERTIGEN Ergebnissen aus vorhandenen
// Daten, gebündelten Rückfragen und der Zahl „verbleibende Schritte für dich“ je Paket. Nur künstliche, gekennzeichnete
// Daten (TESTSZENARIO); fremde Adressen gesperrt (guard). Geprüft wird je Szenario: nichts erfunden (keine Zahlen, die
// nicht eingetragen sind), fehlende Angaben sind markiert, Entscheidungen bleiben beim Gründer und werden nie mit anderen
// Rückfragen vermischt, frühere Forms-Anmeldungen zählen nie als Registrierungen der neuen App.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

async function lauf(page, cfg = {}) {
  const g = await guard(page);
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
    if (cfg.marke) S.studio.brand = { ...(S.studio.brand || {}), ...cfg.marke };
    await save();
    FIND_MEMO = null;
    render();
    const P = arbeitspakete();
    const Q = erRueckfragen(P);
    const R = fertigeErgebnisse();
    return {
      pakete: P.map((p) => ({ id: p.id, fid: p.fid || "", titel: p.titel, task: !!p.task, erg: (p.ergebnisse || []).map((x) => x.art), n: p.mensch ? p.mensch.n : null, schritte: p.mensch ? p.mensch.liste : [], aufbau: p.aufbau ? p.aufbau.n : null })),
      frei: (P.erFrei || []).map((x) => x.art),
      rueck: Q.map((q) => ({ k: q.k, t: q.t, angaben: q.angaben, entscheidung: !!q.entscheidung })),
      gesamt: erSchritteGesamt(P).n,
      texte: Object.fromEntries(R.map((x) => [x.art, x.text])),
      fehlt: Object.fromEntries(R.map((x) => [x.art, x.fehlt || []])),
    };
  }, cfg);
  return { ...r, g };
}
const sauber = (r) => {
  expect(r.g.external).toEqual([]);
  expect(r.g.errors).toEqual([]);
  for (const x of Object.values(r.texte)) expect(x).not.toMatch(/undefined|NaN|\[object Object\]|null/);
  // Entscheidungen sind eigene Rückfragen und nie mit anderen gebündelt
  for (const q of r.rueck.filter((q) => q.entscheidung)) expect(q.k).toMatch(/^entscheidung:/);
  for (const q of r.rueck.filter((q) => !q.entscheidung)) expect(q.t).not.toMatch(/^Entscheidung/);
  for (const p of r.pakete) {
    expect(p.n).toBe(p.schritte.length);
    expect(new Set(p.schritte).size).toBe(p.schritte.length); // kein Schritt doppelt
  }
};

const paket = (r, id) => r.pakete.find((p) => p.id === id);
const begrenzt = (r) => {
  // je Paket höchstens 6 verbleibende Schritte; gesamt (gebündelt) höchstens 15
  for (const p of r.pakete) expect(p.n).toBeGreaterThanOrEqual(1), expect(p.n).toBeLessThanOrEqual(6);
  expect(r.gesamt).toBeLessThanOrEqual(15);
};

test("TESTSZENARIO Null Registrierungen: Zielgruppenanalyse mit 0 als echtem Wert, Fehlendes markiert, eine gebündelte Rückfrage", async ({ page }) => {
  const r = await lauf(page, { kz: { reg_week: { ziel: "20", w: [0, 0, 0, 0] } } });
  sauber(r), begrenzt(r);
  const p = paket(r, "ap-m-go-reg_week");
  expect(p.erg).toEqual(["zielgruppe"]);
  expect(p.schritte[0]).toBe("Paket übernehmen (ein Tipp)");
  expect(r.texte.zielgruppe).toMatch(/Neue Registrierungen pro Woche \(neue App\): 0 \(Stand/);
  expect(r.texte.zielgruppe).toMatch(/Registrierungen gesamt \(neue App\): kein Wert \(unbekannt, nicht 0\)/);
  expect(r.texte.zielgruppe).toMatch(/\[Region fehlt\]/);
  expect(r.rueck.filter((q) => q.k === "marke")).toHaveLength(1); // Region für Marketingplan und Zielgruppe: einmal gefragt
});

test("TESTSZENARIO Keine Kundenaktivität: Kunden-Paket ohne erfundene Ursachen; Analyse nennt 0 Kunden, nichts geschätzt", async ({ page }) => {
  const r = await lauf(page, { kz: { customers: { ziel: "10", w: [0, 0, 0], step: 14 }, active_users: { w: [0, 0], step: 14 } } });
  sauber(r), begrenzt(r);
  expect(paket(r, "ap-m-go-customers").n).toBe(2);
  expect(r.texte.zielgruppe).toMatch(/Kunden \(zahlend\): 0 \(Stand/);
  expect(r.texte.zielgruppe).toMatch(/Aktive Nutzer \(30 Tage\): 0 \(Stand/);
  expect(r.texte.zielgruppe).toMatch(/Nicht vorhanden \(keine Daten – nicht geschätzt\)/);
});

test("TESTSZENARIO Keine Meetup-Anmeldungen: Meetup-Vorbereitung mit Checkliste, Rückwärts-Zeitplan und Einladungsentwurf – nichts versendet", async ({ page }) => {
  const r = await lauf(page, { meetup: { tage: 8, ort: "TESTSZENARIO-Ort", ziel: "20" }, kz: { signups: { ziel: "20", w: [0, 0, 0], step: 2 } } });
  sauber(r), begrenzt(r);
  expect(r.pakete[0].id).toBe("ap-mt-pace");
  expect(r.pakete[0].erg).toEqual(["meetup"]);
  expect(r.pakete[0].schritte).toContain("Beiträge bzw. Einladung freigeben und selbst veröffentlichen/versenden");
  const t = r.texte.meetup;
  expect(t).toMatch(/Anmeldungen erfasst: 0 \(Stand [^)]*\) von 20/);
  expect(t).toMatch(/Zeitplan \(rückwärts vom /);
  expect(t).toMatch(/Ort festlegen – erledigt/);
  expect(t).toMatch(/Einladungstext \(Entwurf, Du-Ansprache, nichts versendet\)/);
  expect(t).toMatch(/\[Uhrzeit fehlt\]/);
  expect(t).toMatch(/\[Anmeldeweg fehlt\]/);
});

test("TESTSZENARIO Stagnierende Reichweite: Marketingplan mit Ausgangswerten und Prüftermin, Zusammenhang kein Ursachenbeweis", async ({ page }) => {
  const r = await lauf(page, { kz: { ig_reach: { w: [800, 805, 798, 802, 801, 799, 800] }, ig_fol: { w: [310, 311, 310], step: 14 } } });
  sauber(r), begrenzt(r);
  const t = r.texte.marketingplan;
  expect(t).toMatch(/^MARKETINGPLAN-ENTWURF – 2 Wochen ab /);
  expect(t).toMatch(/Instagram-Reichweite: 800 \(Stand/);
  expect(t).toMatch(/Instagram-Follower: 310 \(Stand/);
  expect(t).toMatch(/kein Ursachenbeweis/);
  expect(t).toMatch(/nichts davon ist veröffentlicht oder geplant/);
  expect(t).not.toMatch(/deutlich/);
});

test("TESTSZENARIO Wirkungsloses Marketing: als unwirksam bewertete Maßnahme wird nicht erneut empfohlen; die Begründung nennt die Erfahrung", async ({ page }) => {
  const r0 = await lauf(page, { kz: { reg_week: { ziel: "15", w: [9, 9, 8, 8, 7, 7, 6] } } });
  sauber(r0), begrenzt(r0);
  const r = await page.evaluate(async () => {
    const p0 = arbeitspakete().find((p) => p.metric === "reg_week");
    const erste = p0.optionen[0].t;
    S.tasks.push({ id: "ts-mk", title: erste, prio: "mittel", area: "Marketing", due: "", after: "", done: true, updatedAt: Date.now(), measure: { finding: p0.fid, metric: "reg_week", baseline: 9, start: addDays(today(), -40), checkAt: addDays(today(), -20), outcome: "nicht-wirksam" } });
    await save();
    FIND_MEMO = null;
    const p1 = arbeitspakete().find((p) => p.metric === "reg_week");
    return { erste, empf: p1.empfehlung.t, lernen: p1.lernen.map((x) => x.k + ": " + x.t), n: p1.mensch.n };
  });
  expect(r.empf).not.toBe(r.erste);
  expect(r.lernen.join("\n")).toMatch(/nicht wirksam/);
  expect(r.n).toBeLessThanOrEqual(6);
});

test("TESTSZENARIO Fehlende Informationen: nichts als 0 gewertet, Ergebnisse markieren die Lücken", async ({ page }) => {
  const r = await lauf(page, {});
  sauber(r), begrenzt(r);
  expect(r.pakete.map((p) => p.id)).toEqual(expect.arrayContaining(["ap-m-nv", "ap-mt-no"]));
  expect(r.texte.zielgruppe).toMatch(/Neue Registrierungen pro Woche \(neue App\): kein Wert \(unbekannt, nicht 0\)/);
  expect(r.texte.marketingplan).toMatch(/Fehlende Angaben: /);
  expect(r.texte.meetup).toBeUndefined(); // ohne Meetup kein erfundener Termin
  expect(Object.values(r.texte).join("\n")).not.toMatch(/Rückgang/);
});

test("TESTSZENARIO Widersprüchliche Informationen: Datenqualitätsbericht nennt beide Widersprüche, ändert nichts und bündelt die Rückfrage", async ({ page }) => {
  const r = await lauf(page, { kz: { reg_total: { w: [50, 48, 45] }, signups: { w: [5], step: 1, ende: -3 }, attend: { w: [9], step: 1, ende: -3 } } });
  sauber(r), begrenzt(r);
  const t = r.texte.datenqualitaet;
  expect(t).toMatch(/nichts wurde geändert/);
  expect(t).toMatch(/Registrierungen gesamt \(neue App\) sinkt von 48 auf 45 – eine Gesamtzahl kann nicht sinken/);
  expect(t).toMatch(/Mehr Teilnehmende \(9\) als Anmeldungen \(5\)/);
  const q = r.rueck.filter((x) => x.k === "kennzahlen");
  expect(q).toHaveLength(1);
  expect(q[0].angaben).toEqual(expect.arrayContaining(["Registrierungen gesamt (neue App)", "Meetup-Teilnahme"]));
  const werte = await page.evaluate(() => S.metrics.find((m) => m.key === "reg_total").entries.map((e) => e.value));
  expect(werte).toEqual([50, 48, 45]); // nichts korrigiert
});

test("TESTSZENARIO Veraltete Annahmen: veralteter Wert und Gedächtniseintrag mit vergangenem Termin – Bericht im passenden Paket, Eintrag unverändert", async ({ page }) => {
  const r = await lauf(page, { kz: { reg_week: { ziel: "20", w: [6, 7, 5], ende: -30 } }, mem: [{ id: "ts-mem-alt", title: "Plan Frühjahr", text: "Geplant: Start der Kampagne am 01.10.2026 in der Startregion" }] });
  sauber(r), begrenzt(r);
  expect(paket(r, "ap-m-st-reg_week").erg).toEqual(["datenqualitaet"]);
  expect(r.texte.datenqualitaet).toMatch(/letzter Wert vom [^\n]*\(vor 30 Tagen\)/);
  expect(r.texte.datenqualitaet).toMatch(/1 Gedächtniseintrag kündigt Termine an, die vorbei sind: „TESTSZENARIO: Plan Frühjahr“/);
  const m = await page.evaluate(() => S.memory.find((x) => x.id === "ts-mem-alt"));
  expect(m.active).toBe(true);
  expect(m.text).toBe("Geplant: Start der Kampagne am 01.10.2026 in der Startregion");
});

test("TESTSZENARIO Mehrere gleichzeitige Probleme: je Problem ein Paket, Rückfragen je Sachverhalt gebündelt, Entscheidung getrennt", async ({ page }) => {
  const r = await lauf(page, { kz: { reg_week: { ziel: "20", w: [14, 13, 11, 10, 9, 8, 7] }, ig_fol: { w: [310, 312, 311], step: 14 } }, meetup: { tage: 6 }, tasks: [{ id: "ts-preis", title: "Preis festlegen", due: 4, prio: "hoch", area: "Finanzen", decision: true }] });
  sauber(r), begrenzt(r);
  expect(r.pakete.filter((p) => p.id === "ap-m-go-reg_week" || p.id === "ap-dec-ts-preis" || p.id === "ap-mt-ms")).toHaveLength(3);
  expect(paket(r, "ap-mt-ms").schritte).toContain("Meetup-Angaben ergänzen: Ort, Teilnehmerziel");
  expect(r.rueck.map((q) => q.k).sort()).toEqual(["entscheidung:ts-preis", "marke", "meetup"]);
  expect(r.rueck.find((q) => q.k === "meetup").angaben).toEqual(["Ort", "Teilnehmerziel"]);
  expect(r.texte.meetup).toMatch(/Ort festlegen – überfällig – heute nachholen/);
});

test("TESTSZENARIO Kurz vor einer wichtigen Entscheidung: Entscheidung vorne, zwei Schritte, keine Bewertung als Extra-Schritt; App entscheidet nicht", async ({ page }) => {
  const r = await lauf(page, { tasks: [{ id: "ts-e1", title: "Location-Vertrag verlängern", due: 2, prio: "hoch", decision: true }] });
  sauber(r), begrenzt(r);
  const p = r.pakete[0];
  expect(p.id).toBe("ap-dec-ts-e1");
  expect(p.schritte).toEqual(["Paket übernehmen (ein Tipp)", "Entscheiden (vorher Optionen und Kosten eintragen)"]);
  const q = r.rueck.find((x) => x.k === "entscheidung:ts-e1");
  expect(q.entscheidung).toBe(true);
  expect(q.angaben[0]).toMatch(/^bis /);
  const t = await page.evaluate(() => S.tasks.find((x) => x.id === "ts-e1"));
  expect(t.done).toBe(false); // nichts entschieden
});

test("TESTSZENARIO Bereits abgeschlossene Probleme: erreichtes Ziel und erledigte Aufgabe erzeugen weder Paket noch Schritt", async ({ page }) => {
  const r = await lauf(page, { kz: { reg_week: { ziel: "10", w: [8, 10, 12, 13] } }, tasks: [{ id: "ts-alt", title: "Instagram-Beitrag zum Meetup", due: -10, done: true, area: "Marketing" }] });
  sauber(r), begrenzt(r);
  expect(r.pakete.some((p) => p.id === "ap-m-go-reg_week")).toBe(false);
  expect(r.pakete.flatMap((p) => p.schritte).join("\n")).not.toMatch(/Instagram-Beitrag zum Meetup/);
});

test("TESTSZENARIO Frühere Forms-Anmeldungen zählen nie: weder in Analyse noch im Marketingplan als Registrierungen der neuen App", async ({ page }) => {
  const r = await lauf(page, { kz: { reg_hist: { w: [120, 140], step: 30 } } });
  sauber(r), begrenzt(r);
  const alle = Object.values(r.texte).join("\n");
  expect(alle).not.toMatch(/\b(120|140)\b/);
  expect(r.texte.zielgruppe).toMatch(/Getrennt geführt/);
  expect(r.texte.zielgruppe).toMatch(/Registrierungen gesamt \(neue App\): kein Wert \(unbekannt, nicht 0\)/);
  expect(r.texte.marketingplan).toMatch(/Neue Registrierungen pro Woche \(neue App\): kein Wert \(unbekannt, nicht 0\)/);
});
