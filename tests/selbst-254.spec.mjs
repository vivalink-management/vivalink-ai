// 2.54 Selbstverbesserung und Führungskreislauf (Testszenarien, gekennzeichnet; keine echten Geschäftsdaten):
// A Verbesserungspotenziale (erkannt, gerankt, ohne Doppelung, im bestehenden Paket-Fenster),
// B interne Arbeit (Gedächtnis-Dubletten fertig vorbereitet, ein Tipp; Widersprüche nur Analyse),
// C Lernbuch (keine Ergebnisdaten ≠ unwirksam; Korrekturen und Ablehnungen ändern die nächste Empfehlung),
// D Abschluss und Doppelungen, F Entlastung (geschätzt ≠ gemessen), E Vorbericht/Messung in der App,
// G mehrere gleichzeitige, wiederkehrende und bereits abgeschlossene Probleme; frühere Forms-Anmeldungen zählen nie.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

/* Grundszenario: Registrierungen fallen unter das Ziel, Meetup ohne Ort, nahe Entscheidung (alles TESTSZENARIO) */
async function szenario(page) {
  const g = await guard(page);
  await open(page);
  await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const now = Date.now();
    const t = (o) => ({ prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: now, ...o });
    S.tasks = S.tasks.filter((x) => !/^ts-/.test(x.id));
    S.tasks.push(t({ id: "ts-preis", title: "TESTSZENARIO: Preis für Mitgliedschaft festlegen", due: d(4), prio: "hoch", area: "Finanzen", decision: true, why: "Einführung geplant" }));
    const e = (id, n, v) => ({ id, date: d(n), value: v, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now });
    const m = S.metrics.find((x) => x.key === "reg_week");
    (m.goal = "20"), (m.entries = [e("w1", -42, 14), e("w2", -35, 13), e("w3", -28, 11), e("w4", -21, 10), e("w5", -14, 9), e("w6", -7, 8), e("w7", 0, 7)]);
    S.meetup = { date: d(6), place: "", goal: "20", note: "TESTSZENARIO", updatedAt: now };
    S.suggest = Object.fromEntries(Object.entries(S.suggest || {}).filter(([k]) => !k.startsWith("pb_")));
    await save();
    FIND_MEMO = null;
    render();
  });
  return g;
}
const sauber = (g) => {
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
};

test("A Verbesserungspotenziale: erfolglose Reparaturen, Wiederholungen, fehlende Fähigkeiten, Ressourcen, vermeidbare Eingriffe – gerankt, je Ursache einmal", async ({ page }) => {
  const g = await szenario(page);
  const r = await page.evaluate(() => {
    const now = Date.now(),
      H = 3600e3;
    INC = { sent: [], items: { "err:sync.merge": { key: "err:sync.merge", title: "Fehler „sync.merge“", reparaturen: [{ at: now - 2 * H, ok: false, wie: "erneut" }, { at: now - H, ok: false, wie: "erneut" }], versuche: [], wiederkehrend: 1 }, "err:render": { key: "err:render", title: "Fehler „render“", reparaturen: [{ at: now - H, ok: true, wie: "erneut" }], versuche: [] } } };
    const A = [];
    for (let i = 0; i < 3; i++) A.push({ at: now - i * H, name: "fin.entwurf", by: "auto", ok: false, detail: "Zeitüberschreitung" });
    for (let i = 0; i < 2; i++) A.push({ at: now - i * H, name: "kat.widerspruch", by: "auto", ok: false, detail: "abgelehnt: Stufe 2: braucht deine Freigabe (keine aktive Berechtigung)" });
    for (let i = 0; i < 2; i++) A.push({ at: now - i * 24 * H, name: "plan.apply", by: "gruender", ok: true, detail: "erledigt: TESTSZENARIO Hinweis (" + (i + 2) + " geändert)" });
    for (let i = 0; i < 3; i++) A.push({ at: now - i * 24 * H, name: "kat.fristen", by: "auto", ok: true, detail: "mit Berechtigung: 2 Fristen neu" });
    A.push({ at: now - H, name: "lauf.run", by: "auto", ok: true, detail: "" }, { at: now - 25 * H, name: "lauf.run", by: "auto", ok: true, detail: "" }, { at: now - 49 * H, name: "lauf.run", by: "auto", ok: true, detail: "" }); // Routine: keine Wiederholung
    const au = { messung: { laeuft: true, echt: { kiAnalysenOk: 1, kiAnalysenFehl: 4, kiNeurons: 900, claudeGruende: { quellen_noetig: 3 } } }, zusammenarbeit: { ki: { heute: 6, maxJeTag: 6, heuteOk: 1 } } };
    // derselbe Befund kommt auch vom Agenten (Vorbericht) → nur einmal
    const vb = { technik: { verbesserungen: [{ id: "ki_fehlerquote", t: "KI-Analysen scheitern überwiegend", beleg: "4 von 5", nutzen: 4, aufwand: 2 }, { id: "claude_quellen_noetig", t: "Fehlende eigene Fähigkeit", beleg: "3×", nutzen: 4, aufwand: 3 }] } };
    const V = verbesserungspotenziale(S, today(), { actions: A, inc: INC, au, vb });
    return V.map((v) => ({ id: v.id, art: v.art, score: v.score, wer: v.wer, titel: v.titel, beleg: v.beleg, kreislauf: v.kreislauf }));
  });
  const ids = r.map((v) => v.id);
  expect(new Set(ids).size).toBe(ids.length); // keine Doppelung
  expect(ids).toEqual(expect.arrayContaining(["rep:err:sync.merge", "fehl:fin.entwurf", "frei:kat.widerspruch", "agent:ki_fehlerquote", "agent:claude_quellen_noetig", "res:ki_tageslimit"]));
  expect(ids.some((i) => /^gleich:TESTSZENARIO Hinweis/.test(i))).toBe(true); // gleiche Lösung 2× vom Gründer übernommen
  expect(ids.some((i) => /^wdh:kat\.fristen/.test(i))).toBe(true); // dieselbe Arbeit an 3 Tagen
  expect(ids).not.toContain("rep:err:render"); // wirksame Reparatur ist kein Potenzial
  expect(ids.some((i) => /lauf\.run/.test(i))).toBe(false); // Routine zählt nicht als Wiederholung
  // Rangfolge: absteigend nach Punktzahl
  for (let i = 1; i < r.length; i++) expect(r[i - 1].score).toBeGreaterThanOrEqual(r[i].score);
  const rep = r.find((v) => v.id === "rep:err:sync.merge");
  expect(rep.kreislauf).toMatch(/^Fehlerkreislauf/);
  expect(rep.beleg).toMatch(/2 Reparaturverfahren ohne Wirkung/);
  expect(rep.wer).toMatch(/nie automatisch übernommen/);
  const frei = r.find((v) => v.id === "frei:kat.widerspruch");
  expect(frei.titel).toMatch(/Veraltete Gedächtnis-Dubletten ersetzen/);
  expect(frei.wer).toBe("deine Entscheidung"); // keine Freigabe wird vorgeschlagen oder erteilt
  // nichts wurde verändert: Berechtigungen unverändert, keine neue Aufgabe
  const st = await page.evaluate(() => ({ grants: liveGrants().map((x) => x.action), dup: liveTasks().filter((x) => /Verbesserung/.test(x.title)).length }));
  expect(st.grants).not.toContain("kat.widerspruch");
  expect(st.dup).toBe(0);
  // Anzeige im bestehenden Paket-Fenster (kein neuer Menüpunkt)
  await page.evaluate(() => {
    INC = { sent: [], items: { "err:sync.merge": { key: "err:sync.merge", title: "Fehler „sync.merge“", reparaturen: [{ at: Date.now(), ok: false }, { at: Date.now(), ok: false }], versuche: [] } } };
    arbeitSheet();
  });
  await expect(page.locator('#apVerbesserung li[data-vp="rep:err:sync.merge"]')).toContainText("Fehlerkreislauf");
  await expect(page.locator("#apVerbesserung")).toContainText("Erkannt heißt nicht behoben");
  await page.click('#sheet button[data-a="close"]');
  await page.click('nav button[data-id="more"]');
  await expect(page.locator("#app")).not.toContainText("Verbesserungspotenziale"); // kein eigener Bereich unter „Mehr“
  sauber(g);
});

test("C Lernbuch: keine Ergebnisdaten ist nicht unwirksam; wirksam wird wiederverwendet; Korrektur und Ablehnung ändern die Empfehlung", async ({ page }) => {
  const g = await szenario(page);
  const r = await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const p0 = arbeitspakete().find((p) => p.metric === "reg_week");
    const [o1, o2] = p0.optionen.map((o) => o.t);
    // Maßnahme zur Kennzahl ohne neue Werte seit dem Start → keine Ergebnisdaten
    S.metrics.find((m) => m.key === "reg_week").entries.forEach((e) => (e.date = e.date > d(-20) ? d(-21) : e.date));
    S.tasks.push({ id: "ts-od", title: o1, prio: "mittel", area: "Marketing", due: "", after: "", done: false, updatedAt: Date.now(), src: "massnahme", measure: { finding: p0.titel, metric: "reg_week", baseline: { value: 7, date: d(-21) }, start: d(-20), checkAt: d(-3), outcome: null } });
    await save();
    FIND_MEMO = null;
    const B = lernBuch();
    const p1 = arbeitspakete().find((p) => p.metric === "reg_week");
    return { o1, o2, art: B.find((e) => e.id === "ts-od").art, unwirksam: apUnwirksam().map((u) => u.t), empf: p1.empfehlung.t, lernen: lernBegruendungText(p1.lernen) };
  });
  expect(r.art).toBe("ohneDaten");
  expect(r.unwirksam).not.toContain(r.o1); // fehlende Daten zählen nie als unwirksam
  expect(r.lernen).toMatch(/keine Ergebnisdaten – zählt nicht als unwirksam/);
  // Lernstand zeigt das Ergebnisbuch getrennt
  await page.evaluate(() => sheet(`<h1>Lernstand</h1>${lernstandHtml()}`));
  await expect(page.locator('#lernBuch [data-lb="ohneDaten"]')).toContainText("nicht als unwirksam gewertet");
  await expect(page.locator('#lernBuch [data-lb="unwirksam"]')).toHaveCount(0);
  // Korrektur des Gründers: die App-Maßnahme wird gelöscht → diese Option wird nicht noch einmal zuerst empfohlen
  const k = await page.evaluate(async () => {
    const x = S.tasks.find((y) => y.id === "ts-od");
    x.deleted = true;
    touch(x);
    await save();
    FIND_MEMO = null;
    const p = arbeitspakete().find((p) => p.metric === "reg_week");
    return { art: lernBuch().find((e) => e.id === "ts-od").art, empf: p.empfehlung.t, warum: p.empfehlung.warum, korrigiert: p.korrigiert, lernen: lernBegruendungText(p.lernen), mIdx: p.mIdx, n: p.optionen.length };
  });
  expect(k.art).toBe("korrigiert");
  expect(k.korrigiert).toBe(r.o1);
  if (k.n > 1) {
    expect(k.empf).not.toBe(r.o1);
    expect(k.warum).toMatch(/hattest du als Maßnahme gelöscht/);
    expect(k.lernen).toMatch(/^Gewechselt: „/);
  } else expect(k.lernen).toMatch(/keine andere Option/);
  // Wirksam bewertete Maßnahme derselben Kennzahl → „Wiederverwendet“
  const w = await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    S.tasks.push({ id: "ts-wk", title: "TESTSZENARIO: Einladung in der Community", prio: "mittel", area: "Marketing", due: "", after: "", done: true, doneAt: Date.now(), updatedAt: Date.now(), src: "massnahme", measure: { finding: "x", metric: "reg_week", baseline: { value: 7, date: d(-30) }, start: d(-30), checkAt: d(-10), outcome: "wirksam", evaluatedAt: d(-9) } });
    // abgelehnte Empfehlung (Rückmeldung „nicht relevant“)
    const p = arbeitspakete().find((p) => p.metric === "reg_week");
    S.suggest[p.fid] = { mode: "nope", at: Date.now(), until: "" };
    await save();
    FIND_MEMO = null;
    const B = lernBuch();
    const p2 = arbeitspakete().find((q) => q.metric === "reg_week");
    return { lernen: p2 ? lernBegruendungText(p2.lernen) : "", Z: lernBuchZahlen(B) };
  });
  expect(w.Z.wirksam).toBe(1);
  expect(w.Z.korrigiert).toBe(1);
  expect(w.Z.abgelehnt).toBeGreaterThanOrEqual(1);
  expect(w.Z.unwirksam).toBe(0);
  // anderer Ansatz zur selben Kennzahl: als Erfahrung genannt, nicht als „wiederverwendet“ ausgegeben
  expect(w.lernen).toMatch(/Erfahrung zur selben Kennzahl: „TESTSZENARIO: Einladung in der Community“ hat nach deiner Bewertung gewirkt/);
  expect(w.lernen).not.toMatch(/Wiederverwendet/);
  // gleicher Ansatz wirksam → wird wiederverwendet (und ausdrücklich so begründet)
  const wv = await page.evaluate(() => {
    const p = arbeitspakete().find((q) => q.metric === "reg_week");
    const x = S.tasks.find((y) => y.id === "ts-wk");
    x.title = p.empfehlung.t;
    FIND_MEMO = null;
    return lernBegruendungText(arbeitspakete().find((q) => q.metric === "reg_week").lernen);
  });
  expect(wv).toMatch(/Wiederverwendet: „.+“ hat nach deiner Bewertung gewirkt – derselbe Ansatz wird wieder empfohlen/);
  sauber(g);
});

test("C Behoben: Wochen ohne Fortschritt (interner Merker) gelten nicht als „von dir mehrfach zurückgestellt“", async ({ page }) => {
  await szenario(page);
  const r = await page.evaluate(() => {
    S.suggest["pb_m-reg_week"] = { until: addDays(today(), -7), mode: "later", at: Date.now(), sev: 2, n: 3 };
    S.suggest["pb_ap-dec-ts"] = { until: addDays(today(), -7), mode: "later", at: Date.now(), sev: 2, n: 2 };
    FIND_MEMO = null;
    return { zurueck: lernBilanz().wiederholtZurueck, erk: lernErkenntnisse().map((e) => e.k), spaeter: lernstand().spaeter, nicht: lernstand().nicht };
  });
  expect(r.zurueck).toBe(0);
  expect(r.erk).not.toContain("prioritaet");
  expect(r.spaeter).toBe(0);
  expect(r.nicht).toBe(0);
  // echte Rückmeldung des Gründers zählt weiterhin
  const n = await page.evaluate(() => {
    S.suggest["t-od"] = { until: addDays(today(), -1), mode: "later", at: Date.now(), n: 2 };
    return lernBilanz().wiederholtZurueck;
  });
  expect(n).toBe(1);
});

test("D Abschluss: nur wirksam bewertet und nicht mehr offen gilt als abgeschlossen; Doppelungen werden erkannt, nichts geändert", async ({ page }) => {
  const g = await szenario(page);
  const r = await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const now = Date.now();
    const ms = (id, metric, outcome, title) => ({ id, title, prio: "mittel", area: "Marketing", due: "", after: "", done: true, doneAt: now, updatedAt: now, src: "massnahme", measure: { finding: title, metric, baseline: null, start: d(-30), checkAt: d(-5), outcome, evaluatedAt: outcome ? d(-4) : undefined } });
    S.tasks.push(
      ms("ts-zu", "ig_fol", "wirksam", "TESTSZENARIO: Follower-Aktion (bereits abgeschlossenes Problem)"),
      ms("ts-wo", "reg_week", "wirksam", "TESTSZENARIO: Registrierungs-Aktion (Problem besteht weiter)"),
      ms("ts-ub", "ig_reach", null, "TESTSZENARIO: Reichweiten-Aktion ohne Bewertung"),
      { id: "ts-d1", title: "TESTSZENARIO: Flyer für das Meetup drucken", prio: "mittel", area: "Meetup", due: d(5), after: "", done: false, updatedAt: now },
      { id: "ts-d2", title: "TESTSZENARIO: Flyer für das Meetup drucken lassen", prio: "hoch", area: "Meetup", due: "", after: "", done: false, updatedAt: now },
    );
    S.dec = (S.dec || []).concat([
      { id: "ts-v1", titel: "TESTSZENARIO Weg wählen: Preis Mitgliedschaft", status: "offen", updatedAt: now },
      { id: "ts-v2", titel: "TESTSZENARIO Weg wählen: Preis der Mitgliedschaft", status: "offen", updatedAt: now },
    ]);
    await save();
    FIND_MEMO = null;
    const vorher = JSON.stringify([S.tasks.length, S.dec.length]);
    const A = pbAbschluss();
    const D = pbDoppelungen();
    return { A, D, nachher: JSON.stringify([S.tasks.length, S.dec.length]), vorher, pakete: arbeitspakete().map((p) => p.metric) };
  });
  const art = (t) => r.A.find((a) => a.t.includes(t)).art;
  expect(art("bereits abgeschlossenes Problem")).toBe("abgeschlossen");
  expect(art("Problem besteht weiter")).toBe("wiederOffen");
  expect(art("ohne Bewertung")).toBe("unbestaetigt");
  expect(r.pakete).toContain("reg_week");
  expect(r.pakete).not.toContain("ig_fol");
  const d = r.D.map((x) => x.art);
  expect(d).toContain("aufgabe");
  expect(d).toContain("vorlage");
  expect(r.D.find((x) => x.art === "aufgabe").vorschlag).toMatch(/„TESTSZENARIO: Flyer für das Meetup drucken“ behalten \(Frist/);
  expect(r.nachher).toBe(r.vorher); // nur erkannt – nichts gelöscht oder zusammengelegt
  await page.evaluate(() => arbeitSheet());
  await expect(page.locator('#apAbschluss [data-abschluss="abgeschlossen"]')).toContainText("Wirkung bestätigt");
  await expect(page.locator('#apAbschluss [data-abschluss="unbestaetigt"]')).toContainText("nicht als gelöst gezählt");
  sauber(g);
});

test("B Gedächtnis-Dubletten: Zusammenführung fertig vorbereitet, nur mit einem Tipp; Widersprüche und unbestätigte Zusätze werden nicht vermischt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const m = (id, title, text, status, n) => ({ id, cat: "Meetup", art: "fakt", title, text, status, date: d(n), active: true, createdAt: Date.now() + n, updatedAt: Date.now() });
    S.memory = S.memory.filter((x) => !/^ts-/.test(x.id));
    S.memory.push(
      // reine Dublette: gleicher Inhalt
      m("ts-a1", "TESTSZENARIO Treffpunkt Spieleabend", "Treffpunkt ist der Gemeinschaftsraum.", "confirmed", -10),
      m("ts-a2", "TESTSZENARIO Treffpunkt beim Spieleabend", "Treffpunkt ist der Gemeinschaftsraum.", "estimate", -2),
      // Ergänzung bei gleichem Status: Satz wird übernommen
      m("ts-b1", "TESTSZENARIO Ablauf Meetup Kennenlernen", "Beginn mit einer Vorstellungsrunde.", "confirmed", -9),
      m("ts-b2", "TESTSZENARIO Ablauf Meetup Kennenlernen Runde", "Beginn mit einer Vorstellungsrunde. Danach freie Spielrunde.", "confirmed", -3),
      // abweichende Zahl: möglicher Widerspruch → keine Zusammenführung
      m("ts-c1", "TESTSZENARIO Plätze im Raum", "Der Raum hat 20 Plätze.", "confirmed", -8),
      m("ts-c2", "TESTSZENARIO Plätze im Raum gesamt", "Der Raum hat 30 Plätze.", "confirmed", -1),
    );
    await save();
    FIND_MEMO = null;
    const Z = memZusammenfuehren().filter((z) => /^ts-/.test(z.bleibt.id));
    const f = findings().find((x) => x.id === "g-dup");
    const vb = lsgVorbereitet(f);
    return { Z: Z.map((z) => ({ bleibt: z.bleibt.id, weg: z.weg.id, neu: z.neu, bereit: z.bereit })), f: f && { sev: f.sev, title: f.title }, label: vb && vb.label, t: vb && vb.t, kat: katFuer("g-dup"), imPaket: arbeitspakete().some((p) => p.fid === "g-dup") };
  });
  expect(r.f.title).toMatch(/Zusammenführung vorbereitet/);
  expect(r.kat).toBeNull(); // keine Kategorie → nie automatisch, immer ein Tipp des Gründers
  expect(r.imPaket).toBe(false); // kein zusätzliches Arbeitspaket (Doppelung vermieden)
  expect(r.label).toBe("Dubletten zusammenführen");
  expect(r.Z).toEqual(
    expect.arrayContaining([
      { bleibt: "ts-a1", weg: "ts-a2", neu: [], bereit: true }, // bestätigt bleibt, auch wenn älter
      { bleibt: "ts-b2", weg: "ts-b1", neu: [], bereit: true }, // der neuere enthält schon alles
    ]),
  );
  expect(r.Z.some((z) => z.bleibt === "ts-c1" || z.bleibt === "ts-c2")).toBe(false); // 20 ↔ 30 Plätze: nicht zusammengeführt
  // Übernehmen nur durch den Gründer (Aktion plan.apply mit Rückgängig-Punkt)
  const a = await page.evaluate(async () => {
    const res = await lsgApply("g-dup");
    const by = (id) => S.memory.find((x) => x.id === id);
    return { ok: res.ok, a2: { active: by("ts-a2").active, sup: by("ts-a2").supersededBy, deleted: !!by("ts-a2").deleted }, a1: { sup: by("ts-a1").supersedes, grund: by("ts-a1").changeReason, status: by("ts-a1").status }, c: [by("ts-c1").active, by("ts-c2").active], log: ACTIONS.filter((x) => x.name === "plan.apply").pop() };
  });
  expect(a.ok).toBe(true);
  expect(a.a2).toEqual({ active: false, sup: "ts-a1", deleted: false }); // ersetzt, nicht gelöscht (Verlauf bleibt)
  expect(a.a1.sup).toBe("ts-a2");
  expect(a.a1.status).toBe("confirmed");
  expect(a.a1.grund).toMatch(/Zusammengeführt mit/);
  expect(a.c).toEqual([true, true]);
  expect(a.log).toMatchObject({ by: "gruender", ok: true });
  // unterschiedlicher Status mit zusätzlichem Inhalt: vorbereitet, aber nicht anwendbar (nie unbestätigt in bestätigt)
  const s = await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    S.memory.push(
      { id: "ts-e1", cat: "Ziele", art: "fakt", title: "TESTSZENARIO Zielgruppe Studierende", text: "Zielgruppe sind Studierende.", status: "confirmed", date: d(-5), active: true, createdAt: 1, updatedAt: 1 },
      { id: "ts-e2", cat: "Ziele", art: "fakt", title: "TESTSZENARIO Zielgruppe Studierende Region", text: "Zielgruppe sind Studierende. Auch Berufseinsteiger kommen infrage.", status: "estimate", date: d(-1), active: true, createdAt: 2, updatedAt: 2 },
    );
    FIND_MEMO = null;
    const z = memZusammenfuehren().find((x) => x.bleibt.id === "ts-e1");
    return { bereit: z.bereit, neu: z.neu, grund: z.grund };
  });
  expect(s).toMatchObject({ bereit: false, neu: ["Auch Berufseinsteiger kommen infrage."] });
  expect(s.grund).toMatch(/anderen Status/);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test("F Entlastung: geschätzte Zeit ist nie gemessen; Kategorien sind getrennte Sichten; E Messung und Vorbericht in der App", async ({ page }) => {
  const g = await szenario(page);
  const E = await page.evaluate(() => entlastungGeschaeft(S, 7, Date.now(), null));
  expect(E.minArt).toBe("geschaetzt");
  expect(E.gemessenMin).toBeNull();
  await page.evaluate(() => arbeitSheet());
  await expect(page.locator("#apEntlastung")).toContainText("keine Messung vorhanden – die Zahl oben ist nur geschätzt");
  await expect(page.locator("#apEntlastung")).toContainText("eine Empfehlung ist keine erledigte Arbeit");
  // Messung: vor dem Ende keine Bewertung, danach fester Zeitraum mit „keine Aussage“ statt 0
  const h = await page.evaluate(() => {
    const basis = { laeuft: true, beginn: "2026-12-16", tag: 5, abgeschlossen: false, echt: {}, routine: {}, simuliert: {} };
    const vor = messungHtml({ ...basis, auswertung: { fertig: false, von: "2026-12-16", bis: "2026-12-22", endetAm: "2026-12-23T23:30:00.000Z" } });
    const nach = messungHtml({ ...basis, tag: 7, abgeschlossen: true, auswertung: { fertig: true, von: "2026-12-16", bis: "2026-12-22", tageMitDaten: 5, tageOhneDaten: 2, bewertung: [{ art: "hinweis", t: "2 von 7 Tagen ohne Aufzeichnung – dort ist die Leistung unbekannt, nicht 0.", grundlage: "x" }, { art: "keine_aussage", t: "Zu wenige KI-Analysen (1) für eine Erfolgsquote – mindestens 3 nötig.", grundlage: "x" }], hinweis: "Fester Zeitraum" } });
    const alt = messungHtml(basis); // älterer Agent ohne Auswertung
    return { vor, nach, alt };
  });
  expect(h.vor).toMatch(/erst nach dem Ende/);
  expect(h.vor).not.toMatch(/Auswertung Messzeitraum/);
  expect(h.nach).toMatch(/Auswertung Messzeitraum 2026-12-16 bis 2026-12-22/);
  expect(h.nach).toMatch(/keine Aussage: Zu wenige KI-Analysen/);
  expect(h.alt).not.toMatch(/agMessAusw/);
  // Vorbericht: technische Potenziale und ehrliche Grenzen; gleiche Eingabe = keine neue Information
  await page.evaluate(() => {
    VB = { at: Date.now(), v: { v: 1, woche: "2026-W52", tag: today(), erstellt: Date.now(), zustand: "x", aussagen: [], vorwocheGleich: true, technik: { verbesserungen: [{ id: "korrektur_fehl", t: "Eigene Codekorrekturen scheitern wiederholt", beleg: "2 gescheitert", nutzen: 5, aufwand: 4 }] }, grenzen: ["Keine Gedächtnispflege: nur in der App."] } };
    sheet(vorberichtHtml());
  });
  await expect(page.locator("#vbGleich")).toContainText("keine neue Information");
  await expect(page.locator("#vbTechnik")).toContainText("Eigene Codekorrekturen scheitern wiederholt");
  await expect(page.locator("#vbGrenzen")).toContainText("Keine Gedächtnispflege");
  const V = await page.evaluate(() => verbesserungspotenziale(S, today(), { actions: [], inc: null, au: null }).map((v) => v.id));
  expect(V).toContain("agent:korrektur_fehl");
  sauber(g);
});

test("G Mehrere gleichzeitige, wiederkehrende und abgeschlossene Probleme: je Problem ein Paket, keine identische Wiederholung, fertige Ergebnisse ohne Lücken", async ({ page }) => {
  const g = await szenario(page);
  const r = await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const now = Date.now();
    const e = (id, n, v) => ({ id, date: d(n), value: v, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now });
    // stagnierende Follower, keine Meetup-Anmeldungen kurz vor dem Termin, frühere Forms-Anmeldungen (historisch)
    S.metrics.find((m) => m.key === "ig_fol").entries = [e("f1", -28, 310), e("f2", -14, 311), e("f3", -1, 311)];
    const su = S.metrics.find((m) => m.key === "signups");
    (su.goal = "20"), (su.entries = [e("s1", -4, 0), e("s2", -2, 0), e("s3", 0, 0)]);
    const hi = S.metrics.find((m) => m.key === "reg_hist");
    if (hi) hi.entries = [e("h1", -60, 140), e("h2", -30, 160)];
    // bereits abgeschlossenes Problem (wirksam, nicht mehr offen)
    S.tasks.push({ id: "ts-alt", title: "TESTSZENARIO: Webseite verlinkt die App", prio: "mittel", area: "Marketing", due: "", after: "", done: true, doneAt: now, updatedAt: now, src: "massnahme", measure: { finding: "TESTSZENARIO alter Hinweis", metric: null, baseline: null, start: d(-30), checkAt: d(-10), outcome: "wirksam", evaluatedAt: d(-9) } });
    // wiederkehrendes Problem: zwei Wochen ohne Umsetzung
    S.suggest["pb_m-reg_week"] = { until: addDays(pbWoche(), -7), mode: "later", at: now, sev: 2, n: 1 };
    await save();
    FIND_MEMO = null;
    pbMerken(arbeitspakete(), S);
    const P = arbeitspakete();
    return {
      P: P.map((p) => ({ id: p.id, metric: p.metric, fid: p.fid, empf: p.empfehlung.t, weiter: !!p.weiter, vorher: p.weiter && p.weiter.vorher, stufe: p.stand.stufe, lernen: lernBegruendungText(p.lernen), ergebnis: p.ergebnis ? p.ergebnis.text : "", wer: p.wer.map((w) => w.art) })),
      A: pbAbschluss(),
      V: verbesserungspotenziale().map((v) => v.id),
      text: JSON.stringify(P),
    };
  });
  // je Kennzahl höchstens ein Paket
  const m = r.P.filter((p) => p.metric).map((p) => p.metric);
  expect(new Set(m).size).toBe(m.length);
  const reg = r.P.find((p) => p.metric === "reg_week");
  expect(reg.stufe).toBe("wieder");
  expect(reg.empf).not.toBe(reg.vorher); // keine identische Empfehlung erneut
  expect(r.V.filter((v) => v === "emp:reg_week").length).toBe(1);
  // abgeschlossenes Problem: nicht als Paket, aber als abgeschlossen erkannt
  expect(r.A.find((a) => /Webseite verlinkt/.test(a.t)).art).toBe("abgeschlossen");
  for (const p of r.P) {
    expect(p.lernen.length, p.id).toBeGreaterThan(10);
    expect(p.wer, p.id).toContain("gruender"); // Entscheidung bleibt beim Gründer
    expect(p.ergebnis + p.lernen, p.id).not.toMatch(/undefined|NaN|\[object Object\]/);
  }
  // frühere Forms-Anmeldungen erscheinen nie als Registrierungen der neuen App
  expect(r.text).not.toMatch(/\b(140|160)\b[^"]{0,40}Registrierung/);
  expect(new Set(r.V).size).toBe(r.V.length);
  sauber(g);
});
