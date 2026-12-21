// 2.56 Auftrag Abschnitte 7, 10 und 11: vollständigere fertige Arbeitsergebnisse (Marketingplan mit Beitragsentwürfen und
// Prüfkriterien, Meetup mit Erinnerung, Rückblick und Erfolgskontrolle, neue Ergebnisse Entscheidungsvorlage,
// Erfolgskontrolle, Wissens- und Aufgabenorganisation, Rechercheauswertung), Lernen aus Korrekturen und unnötigen Eingriffen
// (regelbasiert bzw. gespeichertes Erfahrungswissen, kein Modelltraining, nie Lösungen aus KI-Übungen) und Übernahme der
// Ergebnisse von Agent 1.18.0 ohne doppelte Arbeit oder Anzeige. Nur künstliche, gekennzeichnete Daten (TESTSZENARIO);
// fremde Adressen gesperrt (guard) – keine Anfrage nach außen.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

const SAUBER = /undefined|NaN|\[object Object\]|null/;
async function start(page) {
  const g = await guard(page);
  await open(page);
  return g;
}
const ende = (g) => {
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
};

test("Marketingplan: Beitragsentwurf je freiem Termin nur aus bestätigten Markenangaben, Aufruf mit bestätigtem Anmeldeweg, Prüfkriterien relativ zum Ausgangswert", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(async () => {
    const now = Date.now();
    const e = (k, n, v) => ({ id: k + n, date: addDays(today(), n), value: v, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now });
    S.metrics.find((m) => m.key === "ig_reach").entries = [e("ig_reach", -7, 800), e("ig_reach", 0, 800)];
    S.studio.brand = { ...(S.studio.brand || {}), name: "TESTSZENARIO-Marke", concept: "Spieleabende in kleinen Runden; neue Leute kennenlernen", signup: "testszenario.example/anmelden", signupStatus: "bestaetigt", audience: "", goals: [] };
    S.studio.settings = { ...(S.studio.settings || {}), time: "18:00" };
    await save();
    const m = erMarketingplan();
    S.studio.brand = { ...S.studio.brand, signup: "", signupStatus: "offen" };
    const ohne = erMarketingplan();
    return { text: m.text, frei: m.frei, ohne: ohne.text, rueck: ohne.rueck };
  });
  expect(r.frei).toBeGreaterThan(0);
  expect(r.text).toMatch(/Beitragsentwürfe je freiem Termin \(nur Entwürfe – freigeben und veröffentlichen nur du\):/);
  const texte = r.text.split("\n").filter((x) => /^ {3}Text: „/.test(x));
  expect(texte).toHaveLength(r.frei); // je freiem Termin genau ein Entwurf
  for (const t of texte) {
    expect(t).toMatch(/Jetzt anmelden: testszenario\.example\/anmelden/);
    expect(t).not.toMatch(/\b\d+ ?(%|Euro|€|Teilnehmer|Personen)/); // keine erfundenen Zahlen im Entwurf
  }
  expect(r.text).toMatch(/, 18:00 Uhr \(Studio-Einstellung\) – /);
  expect(r.text).toMatch(/Prüfkriterien am [^\n]*\(Prüfkriterium, kein Ursachenbeweis; Schwelle = Richtwert \+10 % gegenüber dem Ausgangswert, Annahme\)/);
  expect(r.text).toMatch(/- Instagram-Reichweite: mindestens 880 \(Ausgangswert 800 vom /);
  expect(r.text).toMatch(/- Neue Registrierungen pro Woche \(neue App\): \[Ausgangswert fehlt\] – Prüfung erst nach dem ersten eingetragenen Wert möglich/);
  // ohne bestätigten Anmeldeweg: Lücke statt erfundener Adresse, einmal als Rückfrage
  for (const t of r.ohne.split("\n").filter((x) => /^ {3}Text: „/.test(x))) expect(t).toMatch(/\[Anmeldeweg fehlt\]( · Mehr auf [^“]+)?“$/);
  expect(r.rueck.filter((x) => x[1] === "bestätigter Anmeldeweg für die neue App")).toHaveLength(1);
  expect(r.text + r.ohne).not.toMatch(SAUBER);
  ende(g);
});

test("Meetup: Erinnerung, Rückblick-Entwurf und Erfolgskontrolle nur aus eingetragenen Werten; Checkliste mit Terminen; Uhrzeit als Rückfrage", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(async () => {
    const now = Date.now();
    S.meetup = { date: addDays(today(), 12), place: "TESTSZENARIO-Ort", goal: "20", note: "TESTSZENARIO", updatedAt: now };
    S.metrics.find((m) => m.key === "signups").entries = [{ id: "su1", date: today(), value: 5, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now }];
    await save();
    FIND_MEMO = null;
    const m = erMeetup();
    const P = arbeitspakete();
    const Q = erRueckfragenNeu(P);
    return { text: m.text, rueckNeu: m.rueckNeu, meetupQ: (Q.find((q) => q.k === "meetup") || {}).angaben || [] };
  });
  expect(r.text).toMatch(/Einladung verschickt [^\n]*\(Termin \d+\.\d+\.\d{4}\)/);
  expect(r.text).toMatch(/Erinnerung an die Angemeldeten \(Entwurf unten\) \(Termin \d+\.\d+\.\d{4}\)/);
  expect(r.text).toMatch(/Erinnerungstext \(Entwurf, am \d+\.\d+\.\d{4}, nichts versendet\):\n„Kurze Erinnerung: [^\n]*in\/bei TESTSZENARIO-Ort – \[Uhrzeit fehlt\]/);
  expect(r.text).toMatch(/Rückblick-Entwurf \(nach dem Meetup, nur mit echten Eindrücken\):\n„Danke an alle, die am [^\n]*– \[Teilnehmerzahl, nach dem Meetup eintragen fehlt\]/);
  expect(r.text).toMatch(/- Anmeldungen gegenüber Ziel: 5 von 20 \(25 %, Stand /);
  expect(r.text).toMatch(/- Teilnahmequote: \[Teilnahme – nach dem Meetup eintragen fehlt\]/);
  expect(r.text).toMatch(/Erfolgskontrolle \(Prüfkriterium, kein Ursachenbeweis\):/);
  expect(r.rueckNeu).toEqual([["meetup", "Uhrzeit"]]);
  expect(r.meetupQ).toContain("Uhrzeit");
  expect(r.text).not.toMatch(SAUBER);
  ende(g);
});

test("Meetup-Teilnahmequote: 0 Anmeldungen eingetragen ergibt keine erfundene Quote; Rückblick nur mit eingetragener Teilnahme", async ({ page }) => {
  const g = await start(page);
  const t = await page.evaluate(async () => {
    const now = Date.now();
    S.meetup = { date: today(), place: "TESTSZENARIO-Ort", goal: "10", updatedAt: now };
    S.metrics.find((m) => m.key === "signups").entries = [{ id: "s0", date: today(), value: 0, status: "confirmed", src: "manuell", updatedAt: now }];
    S.metrics.find((m) => m.key === "attend").entries = [{ id: "a0", date: today(), value: 3, status: "confirmed", src: "manuell", updatedAt: now }];
    await save();
    return erMeetup().text;
  });
  expect(t).toMatch(/- Teilnahmequote: keine Quote berechenbar \(0 Anmeldungen eingetragen\)/);
  expect(t).toMatch(/„Danke an alle, die am [^\n]* – 3 Personen\./);
  expect(t).not.toMatch(/Infinity|NaN/);
  ende(g);
});

test("Neue Ergebnisse: Entscheidungsvorlage (Vor- und Nachteile, Kosten nur eingetragen, Empfehlung keine Entscheidung) und neutrale Vorlage ohne Empfehlung", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(async () => {
    const K = [
      { n: "Wirkung auf Teilnehmende", g: 5 },
      { n: "Aufwand", g: 3 },
    ];
    S.dec = [
      { id: "ts-d1", titel: "TESTSZENARIO: Zweites Format?", frage: "Zweites Meetup-Format starten?", status: "offen", kriterien: K, optionen: [{ n: "Nichts ändern", p: [2, 5], einmalig: 0, monatlich: 0, ertrag: { v: 0, e: 0, g: 0 }, umkehr: 1, risiko: "" }, { n: "Zweites Format", p: [5, 2], einmalig: 300, monatlich: 0, ertrag: { v: 0, e: 0, g: 0 }, umkehr: 1, risiko: "Zu wenig Anmeldungen" }], prognose: {}, pruefAm: "", erstellt: today(), updatedAt: Date.now(), revs: [] },
      { id: "ts-d2", titel: "TESTSZENARIO: Ort wechseln?", frage: "", status: "offen", kriterien: K, optionen: [{ n: "A", p: [3, 3], einmalig: 0, monatlich: 0, ertrag: { v: 0, e: 0, g: 0 }, umkehr: 1 }, { n: "B", p: [3, 3], einmalig: 0, monatlich: 0, ertrag: { v: 0, e: 0, g: 0 }, umkehr: 1 }], prognose: {}, pruefAm: "", erstellt: today(), updatedAt: Date.now(), revs: [] },
    ];
    await save();
    const x = erEntscheidungsvorlage();
    return { text: x.text, status: S.dec.map((d) => d.status) };
  });
  const [a, b] = r.text.split("Frage: ").slice(1);
  expect(a).toMatch(/^Zweites Meetup-Format starten\?/);
  expect(a).toMatch(/A\) Nichts ändern\n {3}Vorteile: Aufwand\n {3}Nachteile: Wirkung auf Teilnehmende\n {3}Kosten: \[Kosten – nicht eingetragen fehlt\]/);
  expect(a).toMatch(/B\) Zweites Format\n {3}Vorteile: Wirkung auf Teilnehmende\n {3}Nachteile: Aufwand; Risiko: Zu wenig Anmeldungen\n {3}Kosten: einmalig 300/);
  expect(a).toMatch(/Empfehlung \(Einschätzung der App, keine Entscheidung\): „/);
  expect(a).toMatch(/Entscheidung: bleibt bei dir/);
  expect(b).toMatch(/Empfehlung: \[Bewertung je Kriterium fehlt\] – alle Optionen sind neutral \(3\) bewertet, darum keine Empfehlung\./);
  expect(b).not.toMatch(/Einschätzung der App/);
  expect(r.status).toEqual(["offen", "offen"]); // nichts entschieden
  expect(r.text).not.toMatch(SAUBER);
  ende(g);
});

test("Neue Ergebnisse: Erfolgskontrolle, Wissens- und Aufgabenorganisation, Rechercheauswertung – nichts geändert, Entscheidungen nie verschoben, Recherche extern und ungeprüft", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(async () => {
    const now = Date.now();
    const d = (n) => addDays(today(), n);
    const t = (o) => ({ prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: now, ...o });
    S.tasks.push(
      t({ id: "ts-mk", title: "TESTSZENARIO: Reel zum Spieleabend", area: "Marketing", done: true, measure: { finding: "m-go-reg_week", metric: "reg_week", baseline: 9, start: d(-40), checkAt: d(-20), outcome: "nicht-wirksam" } }),
      t({ id: "ts-u1", title: "TESTSZENARIO: Flyer drucken", due: d(-5) }),
      t({ id: "ts-u2", title: "TESTSZENARIO: Preis festlegen", due: d(-2), decision: true, prio: "hoch" }),
      t({ id: "ts-u3", title: "TESTSZENARIO: Sponsor anschreiben", prio: "hoch", area: "" }),
    );
    const m = (id, title, text, n) => ({ id, cat: "Meetup", art: "fakt", title, text, status: "confirmed", date: d(n), active: true, createdAt: now + n, updatedAt: now });
    S.memory.push(m("ts-a1", "TESTSZENARIO Treffpunkt Spieleabend", "Treffpunkt ist der Gemeinschaftsraum.", -10), m("ts-a2", "TESTSZENARIO Treffpunkt beim Spieleabend", "Treffpunkt ist der Gemeinschaftsraum.", -2));
    AUF_WISSEN = { liste: [{ art: "meetup_ort", at: now - 864e5, quelle: "recherche", zusammenfassung: "TESTSZENARIO Zusammenfassung", befunde: ["TESTSZENARIO Befund"], quellen: ["https://testszenario.example/a", "http://unsicher.example/b"], unvollstaendig: [] }], laufend: [] };
    VB = { at: now, v: { tag: today(), woche: "2026-W52", massnahmen: { wirksam: 0, unwirksam: 1, offen: 0, ohneBewertung: 0 } } };
    await save();
    const vorher = JSON.stringify(S.tasks.map((x) => [x.id, x.due, x.prio, x.done]));
    const R = Object.fromEntries(fertigeErgebnisse().map((x) => [x.art, x]));
    const nachher = JSON.stringify(S.tasks.map((x) => [x.id, x.due, x.prio, x.done]));
    const mem = S.memory.filter((x) => /^ts-/.test(x.id)).map((x) => x.active);
    VB = { v: null, at: 0 };
    AUF_WISSEN = null;
    return { R: Object.fromEntries(Object.entries(R).map(([k, v]) => [k, { text: v.text, agent: !!v.agent }])), gleich: vorher === nachher, mem };
  });
  const E = r.R.erfolg.text;
  expect(E).toMatch(/Nicht wirksam \(deine Bewertung\) – ähnliche Maßnahmen werden nicht erneut empfohlen:\n- TESTSZENARIO: Reel zum Spieleabend – Neue Registrierungen pro Woche \(neue App\): vorher \[Ausgangswert fehlt\]/);
  expect(E).toMatch(/Maßnahmen-Rückblick: vom Agenten bei ausgeschalteten Geräten vorbereitet am [^\n]* – 0 wirksam, 1 nicht wirksam/);
  expect(r.R.erfolg.agent).toBe(true);
  const W = r.R.wissen.text;
  expect(W).toMatch(/^WISSENSORGANISATION \(Stand [^)]*\) – nichts wurde geändert/);
  expect(W).toMatch(/„TESTSZENARIO Treffpunkt Spieleabend“ und „TESTSZENARIO Treffpunkt beim Spieleabend“|„TESTSZENARIO Treffpunkt beim Spieleabend“ und „TESTSZENARIO Treffpunkt Spieleabend“/);
  expect(W).toMatch(/Veraltete Einträge und Widersprüche stehen im Datenqualitätsbericht \(nicht doppelt\)/);
  expect(r.mem).toEqual([true, true]);
  const A = r.R.aufgaben.text;
  expect(A).toMatch(/„TESTSZENARIO: Preis festlegen“ seit [^\n]*\(Entscheidung – die App verschiebt keine Entscheidungen\)/);
  expect(A).toMatch(/Umordnungsvorschlag[^\n]*\n(- [^\n]*\n)*- „TESTSZENARIO: Flyer drucken“: [^\n]* → /);
  expect(A.split("Umordnungsvorschlag")[1].split("\n").filter((x) => /Preis festlegen/.test(x))).toEqual([]);
  expect(A).toMatch(/Ohne Bereich \(1\): „TESTSZENARIO: Sponsor anschreiben“/);
  expect(A).toMatch(/freigeben nur du/);
  expect(r.gleich).toBe(true);
  const Rc = r.R.recherche.text;
  expect(Rc).toMatch(/^RECHERCHEAUSWERTUNG [^\n]* – externe Recherche, ungeprüft, keine bestätigten Fakten/);
  expect(Rc).toMatch(/Meetup-Ort – Eigene Datenrecherche vom /);
  expect(Rc).toMatch(/Quellen: 1 \(https:\/\/testszenario\.example\/a\)/); // nur https zählt
  expect(Rc).toMatch(/Verwendbar: ja, mit Quellen \(vor einer Entscheidung selbst prüfen\)/);
  for (const x of Object.values(r.R)) expect(x.text).not.toMatch(SAUBER);
  ende(g);
});

test("Arbeitspakete-Fenster: jedes neue Ergebnis mit Kopierknopf, fehlende Angaben einmal gebündelt mit „Warum gefragt“, frühere Forms-Anmeldungen nie als Registrierungen", async ({ page }) => {
  const g = await start(page);
  await page.evaluate(async () => {
    const now = Date.now();
    const d = (n) => addDays(today(), n);
    S.metrics.find((m) => m.key === "reg_hist").entries = [{ id: "h1", date: d(-60), value: 140, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now }];
    S.meetup = { date: d(9), place: "", goal: "", note: "TESTSZENARIO", updatedAt: now };
    S.tasks.push({ id: "ts-u1", title: "TESTSZENARIO: Flyer drucken", prio: "mittel", area: "Organisation", due: d(-5), after: "", done: false, updatedAt: now });
    S.dec = [{ id: "ts-d1", titel: "TESTSZENARIO: Format?", frage: "", status: "offen", kriterien: [{ n: "K", g: 3 }], optionen: [], prognose: {}, pruefAm: "", erstellt: today(), updatedAt: now, revs: [] }];
    await save();
    FIND_MEMO = null;
    render();
  });
  await page.click('#pakete [data-a="pakete"]');
  await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((x) => (x.open = true)));
  for (const art of ["entscheidung", "aufgaben", "meetup", "marketingplan"]) {
    const e = page.locator(`#sheet .er-erg[data-er="${art}"]`);
    await expect(e).toHaveCount(1); // jedes Ergebnis genau einmal (kein Duplikat über Pakete)
    await expect(e.locator('button[data-a="erKopie"]')).toHaveCount(1);
  }
  const rf = await page.locator("#sheet #apRueckfragen li").allTextContents();
  const alle = rf.join("\n");
  expect(alle.match(/bestätigter Anmeldeweg für die neue App/g) || []).toHaveLength(1); // einmal gefragt
  expect(alle).toMatch(/Warum gefragt: /);
  const txt = await page.locator("#sheet").innerText();
  // fertige Ergebnisse, Schritte und Rückfragen: der historische Forms-Wert erscheint nie (die Kennzahl selbst bleibt getrennt geführt)
  const erg = (await page.locator("#sheet .er-erg textarea").evaluateAll((L) => L.map((x) => x.value))).join("\n");
  expect(erg.length).toBeGreaterThan(100);
  expect(erg + (await page.locator("#sheet #apSchritte, #sheet #apRueckfragen").allInnerTexts()).join("\n")).not.toMatch(/\b140\b/);
  expect(txt).not.toMatch(/NaN|undefined|\[object Object\]/);
  ende(g);
});

test("Agent 1.18.0 übernommen: gekennzeichnet „vom Agenten bei ausgeschalteten Geräten vorbereitet am …“, Raster und Zeitplan übernommen statt neu gerechnet, nichts doppelt angezeigt", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(async () => {
    const now = Date.now();
    const d = (n) => addDays(today(), n);
    S.meetup = { date: d(9), place: "TESTSZENARIO-Ort", goal: "20", updatedAt: now };
    await save();
    const ohne = { mt: erMeetup(), mk: erMarketingplan(), U: agentUebernahme() };
    const G = { tag: today(), meetupVorlauf: { datum: d(9), tage: 9, schritte: [{ k: "ort", t: "Ort festlegen", am: d(-5), status: "erledigt" }, { k: "erinnerung", t: "Erinnerung", am: d(7), status: "geplant" }] }, marketingRaster: { ziel: "anmeldungen", jeWoche: 3, termine: [{ datum: d(2), thema: "x" }, { datum: d(4), thema: "y" }], regel: "3 je Woche" }, pruefTermine: [{ am: d(5), was: "Vorabprüfung TESTSZENARIO", art: "vorab" }] };
    AUF.daten = { gerueste: G, messung: { laeuft: true, beginn: d(-3), tag: 4 } };
    AGENT = { ...AGENT, status: { version: "1.18.0", ueberwachung: {} }, items: [{ id: "i1", status: "offen", idem: "wache:frist:aufgaben:" + d(1), at: now - 3600e3 }, { id: "i2", status: "offen", idem: "wache:marketing_luecke", at: now - 3600e3 }] };
    VB = { at: now, v: { v: 1, woche: "2026-W52", tag: today(), erstellt: now, massnahmen: { wirksam: 1, unwirksam: 0, offen: 0, ohneBewertung: 0 }, marketing: { luecke: true, ziel: "anmeldungen" }, meetup: { datum: d(9), tage: 9, ortBekannt: true }, aussagen: [], technik: { verbesserungen: [{ id: "p1", t: "TESTSZENARIO Potenzial", beleg: "2×", nutzen: 3, aufwand: 2 }] }, gerueste: G } };
    const mit = { mt: erMeetup(), mk: erMarketingplan(), U: agentUebernahme() };
    // älteres Raster wird nicht übernommen
    AUF.daten = { ...AUF.daten, gerueste: { ...G, tag: d(-2) } };
    const alt = erMarketingplan();
    AUF.daten = { ...AUF.daten, gerueste: G };
    const P = arbeitspakete();
    const fenster = vorberichtHtml(S, today(), { imFenster: true, P });
    const eigen = vorberichtHtml();
    const vb = vorberichtVerbinden(VB.v, S, today(), P);
    const out = {
      ohne: { mtAgent: ohne.mt.agent, mkAgent: ohne.mk.agent, da: ohne.U.filter((u) => u.da).map((u) => u.k) },
      mt: { agent: mit.mt.agent, text: mit.mt.text },
      mk: { agent: mit.mk.agent, text: mit.mk.text },
      alt: { agent: alt.agent, text: alt.text },
      U: mit.U,
      fenster,
      eigen,
      vb: vb.map((x) => ({ thema: x.thema, ergebnis: x.ergebnis || "" })),
    };
    AUF.daten = null;
    AGENT = { ...AGENT, status: null, items: [] };
    VB = { v: null, at: 0 };
    return out;
  });
  expect(r.ohne.mtAgent).toBe(false);
  expect(r.ohne.mkAgent).toBe(false);
  expect(r.ohne.da).toEqual([]);
  // Meetup: Termine des Agenten übernommen (zwei Schritte des Agenten statt der eigenen sechs)
  expect(r.mt.agent).toBe(true);
  expect(r.mt.text).toMatch(/Termine: vom Agenten bei ausgeschalteten Geräten vorbereitet am [^\n]* – übernommen, nicht neu berechnet/);
  expect(r.mt.text.split("Zeitplan (rückwärts vom ")[1].split("\nTermine: ")[0].split("\n").filter((x) => /^- /.test(x))).toHaveLength(2);
  // Marketing: Raster des Agenten (2 Termine) statt eigener Studio-Tage
  expect(r.mk.agent).toBe(true);
  expect(r.mk.text).toMatch(/Termine: vom Agenten bei ausgeschalteten Geräten vorbereitet am [^\n]* \(Raster „3 je Woche“\) – übernommen, nicht neu berechnet\./);
  expect(r.mk.text.split("Wochenplan:\n")[1].split("\n").filter((x) => /^- [A-Z][a-z] /.test(x)).length).toBeLessThanOrEqual(2);
  expect(r.alt.agent).toBe(false);
  expect(r.alt.text).toMatch(/ist nicht von heute und wurde deshalb nicht übernommen/);
  // Übersicht der zehn Funktionen
  expect(r.U.map((u) => u.k)).toEqual(["vorbericht", "fristen", "marketing", "meetup", "massnahmen", "kennzahlen", "technik", "potenziale", "gerueste", "messung"]);
  const da = Object.fromEntries(r.U.map((u) => [u.k, u.da]));
  expect(da).toEqual({ vorbericht: true, fristen: true, marketing: true, meetup: true, massnahmen: true, kennzahlen: false, technik: true, potenziale: true, gerueste: true, messung: true });
  // im Paket-Fenster: technische Potenziale nur als Verweis, Übernahme-Liste vorhanden
  expect(r.fenster).toMatch(/id="vbTechnikVerweis"/);
  expect(r.fenster).not.toMatch(/id="vbTechnik"/);
  expect(r.fenster).toMatch(/id="agUebernahme"/);
  expect(r.fenster).toMatch(/data-agf="messung" data-da="1"/);
  expect(r.eigen).toMatch(/id="vbTechnik"/); // das eigene Vorbericht-Fenster zeigt weiterhin alles
  expect(r.eigen).not.toMatch(/id="agUebernahme"/);
  // Vorbericht-Punkt „Marketing-Lücke“ verweist auf das fertige Ergebnis statt den Inhalt zu wiederholen
  expect(r.vb.find((x) => x.thema === "marketing").ergebnis).toBe("Marketingplan-Entwurf");
  expect(r.fenster).toMatch(/class="mut vb-verweis">Übernommen in das Ergebnis „Marketingplan-Entwurf“/);
  ende(g);
});

test("Lernen: Korrekturen an Vorlagen, gelöschte Vorschläge und vermeidbare Eingriffe als Erfahrungswissen; Übertragung nennt die Quelle; KI-Übungslösungen nie als Regel", async ({ page }) => {
  const g = await start(page);
  const r = await page.evaluate(async () => {
    const now = Date.now();
    const d = (n) => addDays(today(), n);
    S.dec = [
      { id: "ts-v1", titel: "TESTSZENARIO: Vorlage A", frage: "", status: "verworfen", kriterien: [], optionen: [], prognose: {}, begruendung: "Vorbereitet von der Management AI: x", erstellt: d(-10), entschiedenAm: d(-8), updatedAt: now, revs: [] },
      { id: "ts-v2", titel: "TESTSZENARIO: Vorlage B", frage: "", status: "offen", kriterien: [], optionen: [], prognose: {}, begruendung: "Vorbereitet von der Management AI: y", erstellt: d(-5), updatedAt: now, revs: [{ at: now - 3600e3 }] },
      { id: "ts-v3", titel: "TESTSZENARIO: eigene Vorlage", frage: "", status: "verworfen", kriterien: [], optionen: [], prognose: {}, begruendung: "meine", erstellt: d(-5), updatedAt: now, revs: [] },
    ];
    S.tasks.push(
      { id: "ts-g1", title: "TESTSZENARIO: Vorschlag der KI", src: "ki", deleted: true, prio: "mittel", area: "Organisation", due: "", done: false, updatedAt: now - 864e5 },
      { id: "ts-g2", title: "TESTSZENARIO: eigene Aufgabe", src: "manuell", deleted: true, prio: "mittel", area: "Organisation", due: "", done: false, updatedAt: now - 864e5 },
      { id: "ts-x1", title: "Lösung aus fehler-6 übernehmen", prio: "mittel", area: "Marketing", due: "", done: true, updatedAt: now, measure: { finding: "x", metric: "reg_week", baseline: 9, start: d(-40), checkAt: d(-20), outcome: "wirksam" } },
      { id: "ts-x2", title: "Übungsfall verbesserung-1 als Muster", prio: "mittel", area: "Marketing", due: "", done: true, updatedAt: now, measure: { finding: "x", metric: "reg_week", baseline: 9, start: d(-40), checkAt: d(-20), outcome: "wirksam" } },
    );
    S.suggest = { ...(S.suggest || {}), [LERN_KEY("t-od")]: { sev: 2, n: 3, at: now - 864e5 } };
    S.grants = (S.grants || []).filter((x) => x.action !== "kat.fristen");
    await save();
    const B = lernBuch();
    const arten = B.map((e) => e.art + ":" + e.t);
    const L = lernBegruendung({ titel: "TESTSZENARIO Entscheidung", task: "ts-z", fid: "t-od", metric: "", empfehlung: { t: "" } });
    const zeilen = L.map(lernZeile);
    const grantsUnveraendert = !(S.grants || []).some((x) => x.action === "kat.fristen");
    return { arten, zeilen, L, grantsUnveraendert, regel: lernZeile({ k: "ohneDaten", t: "x" }), erf: lernZeile({ k: "uebertragen", t: "y", von: "„z“" }) };
  });
  expect(r.arten).toContain("vorlageVerworfen:TESTSZENARIO: Vorlage A");
  expect(r.arten).toContain("vorlageBearbeitet:TESTSZENARIO: Vorlage B");
  expect(r.arten.join("\n")).not.toMatch(/eigene Vorlage|eigene Aufgabe/); // nur Vorschläge der App
  expect(r.arten).toContain("aufgabeGeloescht:TESTSZENARIO: Vorschlag der KI");
  expect(r.arten.some((x) => /^eingriffVermeidbar:„Fristen und Prioritäten ordnen“ \(3× von Hand\)/.test(x))).toBe(true);
  expect(r.arten.join("\n")).not.toMatch(/fehler-6|verbesserung-1/); // KI-Übungslösungen nie als Erfahrung
  const vk = r.L.find((x) => x.k === "uebertragen" && /Entscheidungsvorlagen der App überarbeitet oder verworfen/.test(x.t));
  expect(vk.von).toMatch(/„TESTSZENARIO: Vorlage (A|B)“ \(Entscheidungsvorlage der App von dir (verworfen|überarbeitet)/);
  const ev = r.L.find((x) => x.k === "eingriff");
  expect(ev.t).toMatch(/würde das übernehmen, wenn du sie freigibst \(nur du entscheidest\)/);
  expect(r.grantsUnveraendert).toBe(true); // keine Berechtigung erweitert
  expect(r.zeilen.find((x) => /Entscheidungsvorlagen/.test(x))).toMatch(/^\[gespeichertes Erfahrungswissen · Übertragung aus ähnlicher Aufgabe\] .* – übertragen von „TESTSZENARIO/);
  expect(r.regel).toBe("[regelbasiertes Lernen · Regel] x");
  expect(r.erf).toBe("[gespeichertes Erfahrungswissen · Übertragung aus ähnlicher Aufgabe] y – übertragen von „z“");
  ende(g);
});
