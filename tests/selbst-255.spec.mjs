// 2.55 Weiterentwicklung (Testszenarien, gekennzeichnet; keine echten Geschäftsdaten):
// A Verbesserungspotenziale mit dauerhaftem Bearbeitungsstand (10 Stufen, im verschlüsselten Zustand gespeichert, übersteht
//   die Synchronisierung), Entwicklungsauftrag nur für reinen App-Code, nie automatisch gestartet, keine neue Aufgabe/Freigabe,
// C Lernen: Übertragung auf ähnliche Aufgaben, Entwürfe und Recherchen als Erfahrung, drei Arten von „Lernen“ getrennt,
// D Vorbericht 1.18: Stand der technischen Potenziale und Arbeitsgerüste ohne Doppelung,
// F Messzeitraum: zwei Sichten (7 Kalendertage / 7 × 24 h), unbekannt ≠ 0, Einordnung entlastend/informierend,
// G Unabhängigkeit von Claude je Bereich, Beleg nur aus echten Daten, sonst „unbelegt“.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

const sauber = (g) => {
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
};
async function start(page) {
  const g = await guard(page);
  await open(page);
  return g;
}
/* Potenziale aus künstlichen Protokollen: wiederholt erfolglose Reparatur (App-Code), Freigabe fehlt (geschützt),
   fehlende Fähigkeit (blockiert), Tageslimit (geschützt) */
const KONTEXT = () => {
  const now = Date.now(),
    H = 3600e3;
  const inc = { sent: [], items: { "err:render.liste": { key: "err:render.liste", title: "Fehler „render.liste“", reparaturen: [{ at: now - 2 * H, ok: false, wie: "erneut" }, { at: now - H, ok: false, wie: "erneut" }], versuche: [] } } };
  const actions = [];
  for (let i = 0; i < 2; i++) actions.push({ at: now - i * H, name: "kat.widerspruch", by: "auto", ok: false, detail: "abgelehnt: Stufe 2: braucht deine Freigabe (keine aktive Berechtigung)" });
  const au = { zusammenarbeit: { ki: { heute: 6, maxJeTag: 6, heuteOk: 1 } } };
  const vb = { technik: { verbesserungen: [{ id: "claude_quellen_noetig", t: "Fehlende eigene Fähigkeit", beleg: "3×", nutzen: 4, aufwand: 3 }] } };
  return { actions, inc, au, vb };
};

test("A Bearbeitungsstand: Stufen nach festen Regeln, Entwicklungsauftrag nur für App-Code, nichts gestartet, keine Aufgabe, keine Freigabe", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate((src) => {
    const ctx = new Function("return (" + src + ")()")();
    const vor = { tasks: liveTasks().length, grants: liveGrants().map((x) => x.action) };
    const V = verbesserungspotenziale(S, today(), ctx);
    const L = vpStandListe(V);
    const z = (id) => L.aktuell.find((v) => v.id === id);
    const rep = z("rep:err:render.liste");
    return {
      ids: L.aktuell.map((v) => v.id),
      rep: { stufe: rep.stufe, klasse: rep.klasse, loesbar: rep.loesbar, abgrenzung: rep.abgrenzung, auftrag: rep.auftrag && rep.auftrag.text, abnahme: rep.auftrag && rep.auftrag.abnahme.length },
      frei: { stufe: z("frei:kat.widerspruch").stufe, klasse: z("frei:kat.widerspruch").klasse, auftrag: z("frei:kat.widerspruch").auftrag },
      res: { klasse: z("res:ki_tageslimit").klasse, auftrag: z("res:ki_tageslimit").auftrag },
      blockiert: z("agent:claude_quellen_noetig").stufe,
      zurueck: vpZielstufe({ id: "wdh:test", titel: "TESTSZENARIO", score: 3, dringlichkeit: 1 }).stufe,
      nach: { tasks: liveTasks().length, grants: liveGrants().map((x) => x.action) },
      vor,
    };
  }, KONTEXT.toString());
  expect(r.rep).toMatchObject({ stufe: "freigabe", klasse: "code", loesbar: true, abgrenzung: "Fehlerbehebung", abnahme: 4 });
  expect(r.rep.auftrag).toMatch(/^ENTWICKLUNGSAUFTRAG \(vorbereitet, nicht gestartet\)/);
  expect(r.rep.auftrag).toMatch(/Abnahmekriterien \(vorab festgelegt, von der programmierenden KI nicht änderbar\)/);
  expect(r.rep.auftrag).toMatch(/KI_KORREKTUR_AUTO bleibt aus/);
  expect(r.rep.auftrag).toMatch(/nie automatisch zusammengeführt/);
  // geschützte Bereiche: nie selbstständig, kein Entwicklungsauftrag
  expect(r.frei).toEqual({ stufe: "freigabe", klasse: "schutz", auftrag: null });
  expect(r.res).toEqual({ klasse: "schutz", auftrag: null });
  expect(r.blockiert).toBe("blockiert");
  expect(r.zurueck).toBe("zurueck");
  expect(r.nach).toEqual(r.vor); // keine Aufgabe, keine Berechtigung
  sauber(g);
});

test("A Dauerhaft: Stand im verschlüsselten Zustand (S.suggest) übersteht die Synchronisierung; gleiche Ursache = derselbe Eintrag; nicht mehr aufgetreten → abgeschlossen; wieder aufgetreten → weiterbearbeitet", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate((src) => {
    const ctx = new Function("return (" + src + ")()")();
    const V = verbesserungspotenziale(S, today(), ctx);
    const ch1 = vpMerken(V);
    const keys1 = Object.keys(S.suggest).filter((k) => k.startsWith("vp_")).sort();
    const ch2 = vpMerken(verbesserungspotenziale(S, today(), ctx)); // zweiter Lauf: nichts Neues
    const keys2 = Object.keys(S.suggest).filter((k) => k.startsWith("vp_")).sort();
    // Synchronisierung: nur erlaubte Felder bleiben – die Stufe muss erhalten bleiben
    const sync = cleanIncoming({ memory: [], tasks: [], metrics: [], suggest: JSON.parse(JSON.stringify(S.suggest)) }).suggest;
    const stufen = keys1.map((k) => [vpDekodieren(S.suggest[k]), vpDekodieren(sync[k])]);
    const formatOk = keys1.every((k) => /^[A-Za-z0-9_-]{1,80}$/.test(k));
    // Ursache verschwindet → abgeschlossen
    const ohne = { ...ctx, inc: { sent: [], items: {} } };
    vpMerken(verbesserungspotenziale(S, today(), ohne));
    const kRep = vpSchluessel("rep:err:render.liste");
    const abgeschlossen = vpDekodieren(S.suggest[kRep]);
    const listeFertig = vpStandListe(verbesserungspotenziale(S, today(), ohne)).abgeschlossen.map((a) => a.key);
    // tritt wieder auf → derselbe Eintrag, als „wieder aufgetreten“ gekennzeichnet
    const wieder = vpStandListe(verbesserungspotenziale(S, today(), ctx)).aktuell.find((v) => v.id === "rep:err:render.liste");
    const lb = lernBuch().filter((e) => /vp_/.test((e.fid || "") + (e.id || ""))).length;
    return { ch1, ch2, gleich: JSON.stringify(keys1) === JSON.stringify(keys2), stufen, formatOk, abgeschlossen, fertigDrin: listeFertig.includes(kRep), wieder: wieder.wieder, bekannt: wieder.bekannt, lb };
  }, KONTEXT.toString());
  expect(r.ch1).toBe(true);
  expect(r.ch2).toBe(false);
  expect(r.gleich).toBe(true);
  expect(r.formatOk).toBe(true);
  for (const [a, b] of r.stufen) expect(b).toBe(a);
  expect(r.abgeschlossen).toBe(7);
  expect(r.fertigDrin).toBe(true);
  expect(r.wieder).toBe(true);
  expect(r.bekannt).toBe(true);
  expect(r.lb).toBe(0); // interne Merker sind keine Ablehnungen des Gründers
  sauber(g);
});

test("A Anzeige im bestehenden Paket-Fenster: Stufe, Stand und kopierbarer Entwicklungsauftrag – kein neuer Menüpunkt", async ({ page }) => {
  const g = await start(page);
  await page.evaluate(() => {
    INC = { sent: [], items: { "err:render.liste": { key: "err:render.liste", title: "Fehler „render.liste“", reparaturen: [{ at: Date.now(), ok: false }, { at: Date.now(), ok: false }], versuche: [] } } };
    arbeitSheet();
  });
  const li = page.locator('#apVerbesserung li[data-vp="rep:err:render.liste"]');
  await expect(li.locator(".vp-stufe")).toHaveText("Freigabe erforderlich");
  await expect(li.locator(".vp-stand")).toContainText("selbstständig lösbar ✓");
  await expect(li.locator("textarea.vp-auftrag")).toHaveValue(/ENTWICKLUNGSAUFTRAG/);
  await expect(li.locator('button[data-a="erKopie"]')).toHaveText("Entwicklungsauftrag kopieren");
  await page.click('#sheet button[data-a="close"]');
  await page.click('nav button[data-id="more"]');
  await expect(page.locator("#app")).not.toContainText("Verbesserungspotenziale");
  sauber(g);
});

test("C Lernen überträgt auf ähnliche Aufgaben (Thema), nennt die Quelle; Entwürfe und Recherchen als Erfahrung; drei Arten sichtbar getrennt", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const now = Date.now();
    const e = (id, n, v) => ({ id, date: d(n), value: v, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now });
    // Erfahrung bei einer ANDEREN Marketing-Kennzahl (Follower): Maßnahme wirksam bewertet
    S.tasks.push({ id: "ts-fol", title: "TESTSZENARIO: Instagram-Reel mit Community-Fragen", prio: "mittel", area: "Marketing", due: "", after: "", done: true, updatedAt: now, measure: { finding: "x", metric: "ig_fol", baseline: 300, start: d(-40), checkAt: d(-20), outcome: "wirksam" } });
    // neue, ähnliche Aufgabe: Reichweite sinkt
    const m = S.metrics.find((x) => x.key === "ig_reach");
    m.entries = [e("r1", -21, 900), e("r2", -14, 820), e("r3", -7, 700), e("r4", 0, 560)];
    // App-Entwürfe: zwei freigegeben, einer abgelehnt
    S.studio.posts.push({ id: "ts-p1", auto: true, status: "freigegeben", date: d(-3), title: "TESTSZENARIO Entwurf 1" }, { id: "ts-p2", auto: true, status: "veroeffentlicht", date: d(-5), title: "TESTSZENARIO Entwurf 2" }, { id: "ts-p3", auto: true, status: "abgelehnt", date: d(-4), title: "TESTSZENARIO Entwurf 3" });
    await save();
    FIND_MEMO = null;
    const p = arbeitspakete().find((x) => x.metric === "ig_reach");
    const B = lernBuch();
    const Z = lernBuchZahlen(B);
    sheet(lernBuchHtml());
    return { lernen: p ? p.lernen : null, Z, arten: lernArten(B).map((a) => [a.k, a.aktiv]), quelle: LERN_QUELLE };
  });
  expect(r.lernen).not.toBeNull();
  const ue = r.lernen.filter((x) => x.k === "uebertragen").map((x) => x.t);
  expect(ue.join("\n")).toMatch(/^Übertragen aus einer ähnlichen Aufgabe \(Thema Marketing\/Instagram\): „TESTSZENARIO: Instagram-Reel mit Community-Fragen“ hat nach deiner Bewertung gewirkt/m);
  expect(ue.join("\n")).toMatch(/Entwürfe der App: 2 von dir freigegeben, 1 abgelehnt/);
  expect(r.quelle.uebertragen).toBe("Übertragung aus ähnlicher Aufgabe");
  expect(r.Z.entwurfHilfreich).toBe(2);
  expect(r.Z.entwurfAbgelehnt).toBe(1);
  expect(r.Z.unwirksam || 0).toBe(0); // Abgelehnte Entwürfe sind keine unwirksamen Maßnahmen
  expect(r.arten).toEqual([["regel", true], ["erfahrung", true], ["training", false]]);
  await expect(page.locator('#lernArten [data-lernart="training"]')).toContainText("Modelltraining: Nicht vorhanden");
  await expect(page.locator('#lernArten [data-lernart="erfahrung"]')).toContainText("Marketing/Instagram");
  sauber(g);
});

test("C Ohne ähnliche Erfahrung keine erfundene Übertragung; fehlende Ergebnisse bleiben „nicht unwirksam“", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    const now = Date.now();
    const e = (id, n, v) => ({ id, date: d(n), value: v, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now });
    const m = S.metrics.find((x) => x.key === "reg_week");
    (m.goal = "20"), (m.entries = [e("w1", -21, 12), e("w2", -14, 10), e("w3", -7, 8), e("w4", 0, 6)]);
    // Finanz-Erfahrung (anderes Thema) darf nicht übertragen werden
    S.tasks.push({ id: "ts-fin", title: "TESTSZENARIO: Preisstaffel einführen", prio: "mittel", area: "Finanzen", due: "", after: "", done: true, updatedAt: now, measure: { finding: "x", metric: "inc", baseline: 1, start: d(-40), checkAt: d(-20), outcome: "wirksam" } });
    await save();
    FIND_MEMO = null;
    const p = arbeitspakete().find((x) => x.metric === "reg_week");
    return { lernen: p.lernen.map((x) => x.k + ": " + x.t), arten: lernArten([]).map((a) => a.t) };
  });
  expect(r.lernen.join("\n")).not.toMatch(/Übertragen/);
  expect(r.lernen.join("\n")).not.toMatch(/Preisstaffel/);
  expect(r.arten[1]).toMatch(/Noch keine Einträge – es gibt nichts zu übertragen \(das ist kein Mangel an Wirkung\)/);
  sauber(g);
});

test("D Vorbericht 1.18: Stand je technischem Potenzial und Arbeitsgerüste – Termine nur einmal (in den fertigen Ergebnissen)", async ({ page }) => {
  const g = await start(page);
  await page.evaluate(() => {
    const d = (n) => addDays(today(), n);
    S.meetup = { date: d(10), place: "TESTSZENARIO-Ort", goal: "20", note: "TESTSZENARIO", updatedAt: Date.now() };
    VB = {
      at: Date.now(),
      v: {
        v: 1, woche: "2026-W52", tag: today(), erstellt: Date.now(), zustand: "x", aussagen: [],
        technik: { verbesserungen: [{ id: "korrektur_fehl", t: "Eigene Codekorrekturen scheitern wiederholt", beleg: "2 gescheitert", nutzen: 5, aufwand: 4 }], stand: { korrektur_fehl: { stufe: "weiterhin", seit: "2026-W50", wochen: 3, woche: "2026-W52" } } },
        gerueste: { tag: today(), meetupVorlauf: { datum: d(10), tage: 10, schritte: [{ k: "ort", t: "Ort festlegen", am: d(-4), status: "faellig" }] }, marketingRaster: null, pruefTermine: [{ am: d(8), was: "Vorabprüfung Meetup am " + d(10) + ": Anmeldungen und Ort", art: "vorab" }], hinweis: "x" },
      },
    };
    sheet(vorberichtHtml());
  });
  await expect(page.locator('#vbTechnik li[data-vbp="korrektur_fehl"] .vb-pstand')).toHaveText("weiterhin offen · seit 3 Wochen");
  await expect(page.locator("#vbGerueste")).toContainText("Meetup-Zeitplan → im Ergebnis „Meetup-Vorbereitung“");
  await expect(page.locator("#vbGerueste li")).toHaveCount(1);
  // die App übernimmt den Zeitplan des Agenten in das fertige Ergebnis (nicht als zweite Liste)
  const t = await page.evaluate(() => erMeetup().text);
  expect(t).toMatch(/MEETUP-VORBEREITUNG/);
  const V = await page.evaluate(() => verbesserungspotenziale(S, today(), { actions: [], inc: null, au: null, vb: VB.v }).find((v) => v.id === "agent:korrektur_fehl"));
  expect(V.beleg).toMatch(/seit 3 Wochen/);
  sauber(g);
});

test("F Messzeitraum: zwei Sichten mit exaktem Beginn, nie zurückgesetzt; unbekannt statt 0; 7 × 24 h maßgeblich; Agent 1.17 ohne Endtag ehrlich", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(() => {
    const START = Date.UTC(2026, 11, 16, 23, 31, 7);
    const basis = { laeuft: true, beginn: "2026-12-16", tag: 7, abgeschlossen: false, echt: {}, routine: {}, simuliert: {} };
    // Agent 1.17: nur endetAm (= Beginn + 7 × 24 h)
    const alt = messungSichtenDaten({ ...basis, auswertung: { fertig: false, von: "2026-12-16", bis: "2026-12-22", endetAm: new Date(START + 7 * 864e5).toISOString() } }, Date.UTC(2026, 11, 21, 12));
    // nach dem Ende, Agent 1.17: Kalendersicht aus der Auswertung, 7×24-Sicht unbekannt (Endtag fehlt)
    const echt = { selbstErledigt: 4, kiAnalysenOk: 9, kiAnalysenFehl: 1, eingriffe: 1, wirkungBelegt: 1, korrekturenVorbereitet: 2 };
    const m17 = { ...basis, abgeschlossen: true, auswertung: { fertig: true, von: "2026-12-16", bis: "2026-12-22", endetAm: new Date(START + 7 * 864e5).toISOString(), tageMitDaten: 7, echt, routineGesamt: 120, simuliertGesamt: 3, bewertung: [], hinweis: "" } };
    const nach17 = messungSichtenDaten(m17, Date.UTC(2026, 11, 24, 8));
    // Agent 1.18: beide Sichten geliefert
    const m18 = { ...basis, beginnAt: new Date(START).toISOString(), abgeschlossen: true, auswertung: { ...m17.auswertung, sichten: { kalender: { echt, routineGesamt: 120, simuliertGesamt: 3 }, vollstaendig: { echt: { ...echt, selbstErledigt: 5 }, routineGesamt: 130, simuliertGesamt: 3 } } } };
    const nach18 = messungSichtenDaten(m18, Date.UTC(2026, 11, 24, 8));
    const kat = messungKategorien(nach18.vollstaendig.werte);
    const leer = messungEinordnung({ echt: {}, routineGesamt: 0 });
    const info = messungEinordnung({ echt: { kiAnalysenOk: 5 }, routineGesamt: 40 });
    const html = messungSichtenHtml(m17, Date.UTC(2026, 11, 24, 8)); // fester Zeitpunkt nach dem Ende (unabhängig vom Testdatum)
    const gesamt = messungHtml(m17);
    return { alt, nach17, nach18, kat, leer, info, ent: messungEinordnung(nach18.vollstaendig.werte), html, gesamt };
  });
  expect(r.alt.beginn).toEqual({ at: Date.UTC(2026, 11, 16, 23, 31, 7), quelle: "aus dem Ende (Agent 1.17)" });
  expect(r.alt.kalender).toMatchObject({ von: "2026-12-16", bis: "2026-12-22", endetAm: Date.UTC(2026, 11, 23), fertig: false });
  expect(r.alt.vollstaendig).toMatchObject({ endetAm: Date.UTC(2026, 11, 23, 23, 31, 7), endTag: "2026-12-23", fertig: false });
  expect(r.nach17.kalender.werte.echt.selbstErledigt).toBe(4);
  expect(r.nach17.vollstaendig.werte).toBeUndefined(); // nie aus der Kalendersicht „ergänzt“
  expect(r.nach17.vollstaendig.fehltTag).toBe("2026-12-23");
  expect(r.nach18.massgeblich).toBe("vollstaendig");
  expect(r.nach18.beginn.quelle).toBe("gespeichert");
  expect(r.nach18.vollstaendig.werte.echt.selbstErledigt).toBe(5);
  const K = Object.fromEntries(r.kat.map((k) => [k.k, k.v]));
  expect(K).toEqual({ probleme: null, massnahmen: null, vorbereitet: 2, abgeschlossen: 5, routine: 130, tests: 3, ki: "9 · 1", claude: null, eingriffe: 1, geschaetzt: null, gemessen: null, wirkung: 1 }); // ab 2.57: eigene KI und Claude-Rückgriffe; nicht gelieferter Zähler = unbekannt
  expect(r.ent.art).toBe("entlastend");
  expect(r.ent.t).toMatch(/Zeitersparnis ist nicht gemessen/);
  expect(r.info.art).toBe("informierend");
  expect(r.leer.art).toBe("keine_aussage");
  expect(r.gesamt).toMatch(/id="agMessSichten"/); // Teil der bestehenden Karte „Messung Echtbetrieb“
  expect(r.html).toMatch(/data-messsicht="kalender"[^]*abgeschlossen[^]*data-einordnung="entlastend"/);
  expect(r.html).toMatch(/Die Messung wird nie zurückgesetzt/);
  expect(r.html).toMatch(/Der Endtag 2026-12-23 wird von Agent 1\.17 nicht mitgeliefert/);
  expect(r.html).toMatch(/Mehr › Hintergrund-Agent › Aufträge › „Messung Echtbetrieb“ \(nur auf einem Gerät mit deinem Geräteschlüssel lesbar\)/);
  expect(r.html).toMatch(/<span class="mut">unbekannt<\/span>/);
  // im Paket-Fenster steht nur der Hinweis, wo die Messung zu finden ist (keine zweite Anzeige)
  await page.evaluate(() => arbeitSheet());
  await expect(page.locator("#apMessOrt")).toContainText("Messung Echtbetrieb");
  await expect(page.locator("#agMessSichten")).toHaveCount(0);
  sauber(g);
});

test("G Unabhängigkeit von Claude: je Bereich Einstufung; Beleg nur aus echten Daten, sonst „unbelegt“; im bestehenden Bereich „Fähigkeiten“", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(async () => {
    const ohne = unabhaengigkeit({ messung: null, actions: [], wissen: [] });
    const mit = unabhaengigkeit({ messung: { laeuft: true, echt: { kiAnalysenOk: 9, kiAnalysenFehl: 1, claudeRueckgriffe: 2, claudeGruende: { recherche_ohne_freigabe: 2 }, actionsMinuten: 38, serverReparaturen: 1, stoerungenSelbstBehoben: 1 } }, actions: [{ at: Date.now(), name: "kat.fristen", by: "auto", ok: true }], wissen: [{ quelle: "recherche" }, { quelle: "claude" }] });
    await autonomySheet();
    return { ohne, mit };
  });
  const bereiche = ["unternehmen", "recherche", "analyse", "fehler", "weiter", "tests", "qs", "pr", "release", "agent", "kiworker", "vltest"];
  expect(r.ohne.map((u) => u.k)).toEqual(bereiche);
  for (const u of r.ohne) expect(u.beleg).toBeNull();
  const M = Object.fromEntries(r.mit.map((u) => [u.k, u]));
  expect(M.analyse.beleg).toMatch(/^9 KI-Analysen erfolgreich, 1 fehlgeschlagen/);
  expect(M.recherche.beleg).toBe("1 eigene Recherche(n), 1 über Claude (gemeinsames Wissen)");
  expect(M.recherche.claude).toBe(2);
  expect(M.tests.beleg).toMatch(/38 Minuten GitHub Actions/);
  expect(M.weiter.klasse).toBe("zwingend");
  expect(M.agent.klasse).toBe("vorbereitet");
  expect(M.weiter.beleg).toBeNull(); // keine Daten → nie erfunden
  await expect(page.locator("#faehig #unabh")).toHaveCount(1);
  await expect(page.locator('#unabh li[data-bereich="weiter"]')).toContainText("Claude zwingend");
  await expect(page.locator('#unabh li[data-bereich="weiter"] [data-beleg="nein"]')).toContainText("unbelegt");
  sauber(g);
});
