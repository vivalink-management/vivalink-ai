// Version 2.45.0 (Entwicklungsauftrag des Gründers vom 15.12.2026): die Management AI erledigt erlaubte Arbeit tatsächlich.
// Prüfszenarien aus §31 mit realistischen, KÜNSTLICHEN Daten (Musterstadt, example.invalid), die die beobachteten Fehler
// nachbilden: 6-Stunden-Sperre, GitHub-Fehlermeldung als Rechnung, historische Meetup-Daten, überholter Sync-Konflikt,
// vorhandene Claude-Recherche, veraltetes Lagebild, doppelte Sicherheitshinweise, Entwürfe mit vergangenem Datum.
import { test, expect } from "@playwright/test";
import { guard, open, nav } from "./helpers.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const dm = (n) => {
  const d = new Date(Date.now() + n * 864e5);
  return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + ".";
};
const freigabe = (page, k) => page.evaluate((k) => { const r = addGrant(k, addDays(today(), 30), 20); return r.ok; }, k);

test("§5 Lauf: Zeitsperre nur für den automatischen Start; manueller Lauf und neue Kategorie-Freigabe laufen sofort; übersprungen ≠ ausgeführt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (m3) => {
    S.tasks = [{ id: "a1", title: "Flyer-Text für Musterstadt entwerfen", prio: "mittel", area: "Marketing", due: m3, done: false, updatedAt: Date.now() }];
    await save();
    const R0 = await managementLauf({ by: "auto", force: true });
    const auto = await laufBeimStart("start"); // innerhalb von 6 Stunden: gesperrt
    const man = await laufBeimStart("manuell"); // „Jetzt durchlaufen“: nie gesperrt
    addGrant("kat.fristen", addDays(today(), 30), 20);
    await save();
    const nachFreigabe = await laufBeimStart("start"); // neue Freigabe → gezielte Prüfung sofort
    const last = await kvGet("lauf-last");
    return { art0: R0.art, auto: !!auto.gesperrt, manBy: man.by, manGesperrt: !!man.gesperrt, manWiederholt: man.wiederholt, manArt: man.art, frBy: nachFreigabe.by, frKat: nachFreigabe.erledigt.filter((x) => x.kat).map((x) => x.kat), due: S.tasks[0].due, lastArt: last.art, lastBy: last.by };
  }, day(-3));
  expect(r.auto).toBe(true);
  expect(r.manGesperrt).toBe(false);
  expect(r.manBy).toBe("manuell");
  // gleicher Stand innerhalb von 10 Minuten: kein zweites Ausführen, sichtbar als Zeitsperre – nie als „ausgeführt“
  expect(r.manWiederholt).toBe(true);
  expect(r.manArt).toBe("zeitsperre");
  expect(r.frBy).toBe("freigabe");
  expect(r.frKat).toEqual(["kat.fristen"]);
  expect(r.due >= day(0)).toBe(true);
  expect(r.lastBy).toBe("freigabe");
  expect(r.lastArt).toBe("erfolg"); // ab 2.46: acht Ergebnisarten; offene Vorbereitungen machen einen Lauf nicht „teilweise“
  expect(g.errors).toEqual([]);
});

test("§5 Keine Doppelausführung: zwei gleichzeitige Läufe führen eine Kategorie-Arbeit nur einmal aus; Not-Aus und Widerruf wirken sofort; Dubletten-Kategorie bleibt aus", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  expect(await freigabe(page, "kat.fristen")).toBe(true);
  const r = await page.evaluate(async (m3) => {
    S.tasks = [{ id: "a1", title: "Raumliste für Musterstadt aktualisieren", prio: "mittel", area: "Meetup", due: m3, done: false, updatedAt: Date.now() }];
    S.memory.push({ id: "d1", cat: "Wissen", title: "Ort A", text: "Testangabe A", status: "confirmed", active: true, date: today(), createdAt: 1, updatedAt: 1 }, { id: "d2", cat: "Wissen", title: "Ort A", text: "Testangabe B", status: "confirmed", active: true, date: today(), createdAt: 2, updatedAt: 2 });
    await save();
    const [A, B] = await Promise.all([managementLauf({ by: "manuell" }), managementLauf({ by: "manuell" })]);
    const kat = ACTIONS.filter((a) => a.name === "kat.fristen" && a.ok).length;
    const wid = ACTIONS.filter((a) => a.name === "kat.widerspruch").length;
    // Not-Aus: nur Analyse, keine Ausführung
    S.tasks.push({ id: "a2", title: "Zweite Testaufgabe", prio: "mittel", area: "Test", due: addDays(today(), -2), done: false, updatedAt: Date.now() });
    AGENT.status = { einstellungen: { notaus: true } };
    const N = await managementLauf({ by: "manuell", force: true });
    AGENT.status = null;
    // Widerruf: sofort, auch beim manuellen Lauf
    for (const gr of liveGrants()) revokeGrant(gr.id);
    const W = await managementLauf({ by: "manuell", force: true });
    return { a: A.erledigt.filter((x) => x.kat).length + B.erledigt.filter((x) => x.kat).length, wiederholt: [A.wiederholt, B.wiederholt].filter(Boolean).length, kat, wid, notausArt: N.art, notausKat: N.erledigt.filter((x) => x.kat).length, a2nachNotaus: S.tasks.find((t) => t.id === "a2").due, widerrufKat: W.erledigt.filter((x) => x.kat).length, mr: mayRun("kat.widerspruch", "auto").ok, d2: S.memory.find((m) => m.id === "d1").active };
  }, day(-3));
  expect(r.a).toBe(1);
  expect(r.wiederholt).toBe(1);
  expect(r.kat).toBe(1);
  expect(r.wid).toBe(0);
  expect(r.notausArt).toBe("sicherheit"); // ab 2.46: „Durch Sicherheitsregel blockiert“
  expect(r.notausKat).toBe(0);
  expect(r.a2nachNotaus).toBe(day(-2));
  expect(r.widerrufKat).toBe(0);
  expect(r.mr).toBe(false);
  expect(r.d2).toBe(true); // ausgeschaltete Kategorie „Dubletten ersetzen“ wird nicht umgangen
  expect(g.errors).toEqual([]);
});

test("§6 Fristen: verbindliche Fristen nie automatisch verschoben; wiederholt verschobene Aufgabe → Ursache statt neuer Frist; normale Frist realistisch geplant", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  expect(await freigabe(page, "kat.fristen")).toBe(true);
  const r = await page.evaluate(async (m) => {
    S.tasks = [
      { id: "v1", title: "Umsatzsteuer-Voranmeldung beim Finanzamt einreichen", prio: "hoch", area: "Finanzen", due: m.m4, done: false, updatedAt: Date.now() },
      { id: "w1", title: "Ort, Getränke und Ablauf für das Meetup komplett organisieren", prio: "mittel", area: "Meetup", due: m.m4, verschoben: 2, done: false, updatedAt: Date.now() },
      { id: "n1", title: "Bildideen für Musterstadt sammeln", prio: "mittel", area: "Instagram", due: m.m4, done: false, updatedAt: Date.now() },
    ];
    await save();
    const R = await managementLauf({ by: "manuell", force: true });
    const f = FIND_MEMO ? FIND_MEMO : findings();
    const L = lsgTriage(S.tasks.filter((x) => x.due < today()));
    return { v1: S.tasks.find((t) => t.id === "v1").due, w1: S.tasks.find((t) => t.id === "w1").due, n1: S.tasks.find((t) => t.id === "n1"), pr: L.pruefen.map((p) => [p.x.id, !!p.verbindlich, p.wiederholt || 0, p.grund]) };
  }, { m4: day(-4) });
  expect(r.v1).toBe(day(-4));
  expect(r.w1).toBe(day(-4));
  expect(r.n1.due >= day(0)).toBe(true);
  expect(r.n1.verschoben).toBe(1);
  const v = r.pr.find((p) => p[0] === "v1");
  expect(v[1]).toBe(true);
  expect(v[3]).toMatch(/nie automatisch verschoben/);
  const w = r.pr.find((p) => p[0] === "w1");
  expect(w[2]).toBe(2);
  expect(w[3]).toMatch(/Verschieben löst nichts/);
  expect(w[3]).toMatch(/Teilschritte/);
  expect(g.errors).toEqual([]);
});

test("§6 Entwürfe: zeitgebundene und unbelegte Rückblicke archiviert (wiederherstellbar, ≠ abgelehnt), zeitlose neu eingeplant trotz automatischer Termin-Markierung; Inhalt bleibt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  expect(await freigabe(page, "kat.entwuerfe")).toBe(true);
  const r = await page.evaluate(async (m) => {
    const post = (id, title, caption, extra) => ({ id, title, caption, kind: "post", status: "entwurf", date: m.m5, updatedAt: Date.now(), createdAt: Date.now(), ...extra });
    S.studio.posts.push(post("e1", "Ankündigung Spieleabend", "Testtext e1: Am Spieleabend in Musterstadt treffen wir uns zum gemeinsamen Spielen, alle Neuen sind willkommen.", { pillar: "meetup", meetupDate: m.m5 }), post("e2", "Brettspiel-Tipp der Woche", "Kurzer Tipp: Kooperative Spiele eignen sich gut für gemischte Gruppen, weil niemand allein verliert. Welches spielt ihr gern?", { pillar: "tipps", pruefen: "Termin " + fmt(m.m5) + " ist vorbei, der Entwurf wurde nie freigegeben." }), post("e4", "Frage an die Runde", "Was macht für euch einen gelungenen Spieleabend aus: neue Spiele, bekannte Klassiker oder einfach nette Leute am Tisch?", { pillar: "community", pruefen: "Vor neuem Termin überarbeiten: unbestätigt: Termin " + fmt(m.m5) + " ist vorbei, der Entwurf wurde nie freigegeben.." }), post("e3", "Rückblick letztes Meetup", "Rückblick (Testentwurf ohne bestätigte Angaben): So war unser letztes Treffen in der Runde.", { auto: "rueckblick" }));
    await save();
    await managementLauf({ by: "manuell", force: true });
    const P = (id) => S.studio.posts.find((p) => p.id === id);
    return { e1: [P("e1").status, P("e1").archiv, postState(P("e1")), postVomGruenderAbgelehnt(P("e1"))], e2: [P("e2").status, P("e2").date, P("e2").pruefen], e3: [P("e3").status, !!P("e3").archiv], e4: [P("e4").status, P("e4").date >= today(), P("e4").pruefen], text: P("e1").caption };
  }, { m5: day(-5) });
  expect(r.e1[0]).toBe("abgelehnt");
  expect(r.e1[1]).toMatch(/archiviert/);
  expect(r.e1[3]).toBe(false); // Archivieren ist keine Ablehnung durch dich
  expect(r.e2[0]).toBe("entwurf"); // nie veröffentlicht oder freigegeben
  expect(r.e2[1] >= day(0)).toBe(true);
  expect(r.e2[2]).toBe("");
  expect(r.e3).toEqual(["abgelehnt", true]);
  expect(r.e4).toEqual(["entwurf", true, ""]); // bis 2.44 verschachtelte Markierung wird ebenfalls aufgelöst
  expect(r.text).toMatch(/Testtext e1/);
  expect(g.errors).toEqual([]);
});

test("§11 Historische Berichte und vergangene Daten erzeugen keinen Meetup-Widerspruch; echte konkurrierende künftige Angaben schon", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (d) => {
    const alt = Date.now() - 5 * 864e5;
    S.meetup = { date: d.p3iso, place: "", goal: "", updatedAt: Date.now() - 864e5 };
    S.memory.push(
      { id: "h1", cat: "Analyse", title: "Wochenanalyse vom " + d.m15, text: "Stand vom " + d.m15 + ": Meetup am " + d.m15 + " stattgefunden? Nächstes Treffen geplant.", status: "confirmed", active: true, date: today(), createdAt: alt, updatedAt: alt },
      { id: "h2", cat: "Meetup", title: "Meetup-Planung", text: "Meetup am " + d.m20 + " geplant (Testangabe).", status: "confirmed", active: true, date: today(), createdAt: alt, updatedAt: alt },
      { id: "h3", cat: "Meetup", title: "Meetup-Vorbereitung", text: "Meetup am " + d.m10 + " vorbereitet (Testangabe).", status: "confirmed", active: true, date: today(), createdAt: Date.now(), updatedAt: Date.now() },
    );
    await save();
    const vorher = meetupKonflikt();
    const E = meetupEinordnung();
    S.tasks.push({ id: "k1", title: "Meetup am " + d.p9 + " in Musterstadt bewerben", prio: "mittel", area: "Meetup", due: "", done: false, createdAt: Date.now(), updatedAt: Date.now() });
    const nachher = meetupKonflikt();
    return { vorher, geschichte: E.geschichte.map((q) => q.datum), nachher: nachher && nachher.G.map((x) => x.d), h1: S.memory.find((m) => m.id === "h1").text };
  }, { p3iso: day(3), m15: dm(-15), m20: dm(-20), m10: dm(-10), p9: dm(9) });
  expect(r.vorher).toBe(null);
  expect(r.geschichte.sort()).toEqual([day(-20), day(-10)].sort()); // vergangen = Geschichte (wie 30.11./11.12. im beobachteten Fall)
  expect(r.nachher.sort()).toEqual([day(3), day(9)].sort());
  expect(r.h1).toMatch(/^Stand vom/); // historischer Bericht unverändert
  expect(g.errors).toEqual([]);
});

test("§12 Überholter Sync-Konflikt: nach beiden Versionen geändert → als überholt abgeschlossen, Geschichte bleibt, ältere Version überschreibt nie den neueren Wert", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (d) => {
    const t1 = Date.now() - 6 * 864e5, t2 = Date.now() - 3 * 864e5, t3 = Date.now() - 864e5;
    S.meetup = { date: d.neu, place: "Testort Musterstadt", goal: "", updatedAt: t3, revs: [t1, t2] };
    S.conflicts.push({ id: "c1", kind: "record", coll: "meetup", ref: "meetup", kept: { date: d.a, place: "", goal: "", updatedAt: t1 }, other: { date: d.b, place: "", goal: "", updatedAt: t2 }, at: t2, resolved: false });
    // zweiter Fall: aktueller Stand nur neuer als die behaltene Version → bleibt offen, neuester Stand wird in der Entscheidung gezeigt
    S.studio.brand.updatedAt = Date.now() - 2 * 864e5;
    S.conflicts.push({ id: "c2", kind: "record", coll: "brand", ref: "brand", kept: { ...S.studio.brand, region: "", updatedAt: Date.now() - 4 * 864e5 }, other: { ...S.studio.brand, region: "Musterstadt", updatedAt: Date.now() - 864e5 }, at: Date.now() - 864e5, resolved: false });
    const n = cfUeberholtAufloesen();
    await save();
    const c1 = S.conflicts.find((c) => c.id === "c1");
    const ok = resolveConflict("c1", "other"); // bereits abgeschlossen → nichts überschrieben
    return { n, c1: [c1.resolved, c1.choice, c1.auto, !!c1.current, c1.other.date], datum: S.meetup.date, ok, offen: openConflicts().map((c) => c.id), html: conflictHtml(S.conflicts.find((c) => c.id === "c2")) };
  }, { neu: day(3), a: day(-6), b: day(-3) });
  expect(r.n).toBe(1);
  expect(r.c1[0]).toBe(true);
  expect(r.c1[1]).toBe("keep");
  expect(r.c1[2]).toMatch(/überholt durch neuere Änderung/);
  expect(r.c1[3]).toBe(true);
  expect(r.c1[4]).toBe(day(-3)); // Konfliktgeschichte erhalten
  expect(r.datum).toBe(day(3));
  expect(r.ok).toBe(false);
  expect(r.offen).toEqual(["c2"]);
  expect(r.html).toMatch(/Neuester Stand/);
  expect(g.errors).toEqual([]);
});

test("§9/§10 E-Mails: GitHub-Fehlermeldung ist kein Beleg (falsch angelegte Entwürfe nachvollziehbar verworfen, Gebuchtes unberührt); Rechnung und Zahlung getrennt, keine Doppelbuchung", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (dt) => {
    const it = (id, titel, von) => ({ id, titel, detail: "E-Mail von " + von + "\nnur Kopfzeilen", quelle: "email", extern: true, status: "offen", created: Date.now(), sev: 1 });
    const gh = it("g1", "Rechnung oder Beleg: „[beispiel/vivalink-ai] PR run failed: Tests – Version 2.40.0 Belege“", "github.com");
    const neu = belegeNeu(S, [gh, it("g2", "Rechnung oder Beleg: „Your GitHub receipt“", "github.com")]);
    // Altbestand: falsch angelegter, unberührter Entwurf + ein bereits übernommener Beleg (Gebuchtes nie anfassen)
    S.belege = [
      { id: "be-x1", quelle: "email", ref: "alt1", titel: "[beispiel/vivalink-ai] PR run failed: Tests – Version 2.40.0 Belege", von: "github.com", kategorie: "rechnung", datum: dt, erstellt: Date.now(), zustand: "entwurf" },
      { id: "be-x2", quelle: "email", ref: "alt2", titel: "Invoice #4711", von: "rork.example.invalid", kategorie: "rechnung", datum: dt, erstellt: Date.now(), zustand: "uebernommen", finId: "fi-1", art: "ausgabe", betrag: 10 },
      { id: "be-x3", quelle: "email", ref: "alt3", titel: "Zahlungsbestätigung: Your receipt #4711", von: "rork.example.invalid", kategorie: "rechnung", datum: dt, erstellt: Date.now(), zustand: "entwurf" },
      { id: "be-x4", quelle: "email", ref: "alt4", titel: "Zahlungsbestätigung: Payment received", von: "shop.example.invalid", kategorie: "rechnung", datum: dt, erstellt: Date.now(), zustand: "entwurf" },
    ];
    const n = await belegeKorrigieren();
    const z3 = belegZuordnung(S.belege.find((e) => e.id === "be-x3"));
    const z4 = belegZuordnung(S.belege.find((e) => e.id === "be-x4"));
    const doppelt = belegZuFin(S.belege.find((e) => e.id === "be-x3"), { art: "ausgabe", betrag: 10, datum: dt });
    return { neu: neu.map((e) => e.titel), n, x1: S.belege.find((e) => e.id === "be-x1").zustand, x2: S.belege.find((e) => e.id === "be-x2").zustand, z3: z3.k, z4: z4.k, doppelt, grund: belegFalschGrund(S.belege.find((e) => e.id === "be-x1")), log: ACTIONS.filter((a) => a.name === "fin.entwurf").map((a) => a.detail).join(" ") };
  }, day(-1));
  expect(r.neu).toEqual(["Your GitHub receipt"]); // echte Abrechnung eines technischen Anbieters bleibt Beleg
  expect(r.n).toBe(1);
  expect(r.x1).toBe("verworfen");
  expect(r.x2).toBe("uebernommen");
  expect(r.grund).toMatch(/kein Beleg: technische Meldung/);
  expect(r.log).toMatch(/verworfen \(technische Meldungen, nie bearbeitet, nichts gebucht\)/);
  expect(r.z3).toBe("bestaetigt");
  expect(r.z4).toBe("unklar"); // gleicher Absender oder Zeitnähe allein reicht nicht
  expect(r.doppelt.ok).toBe(false);
  expect(r.doppelt.error).toMatch(/Keine zweite Ausgabe/);
  expect(g.errors).toEqual([]);
});

test("§14 Vorhandene Claude-Recherche wird genutzt: kein neuer Rechercheauftrag, Optionen in der Vorlage, Ergebnis lesbar gegliedert", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (d) => {
    S.memory.push({ id: "r1", cat: "Strategie", title: "Startregion", text: "Vivalink startet zuerst in Musterstadt (Testangabe).", status: "confirmed", active: true, date: today(), createdAt: 1, updatedAt: 1 });
    S.meetup = { date: d, place: "", goal: "" };
    AUF_WISSEN = { at: Date.now(), liste: [{ art: "meetup_ort", region: "Musterstadt", at: Date.now() - 864e5, auftrag: "abcd1234", zusammenfassung: "Drei Ortsarten in Musterstadt eignen sich (Testdaten).", befunde: ["Ruhige Räume sind gefragt (Test)"], vorschlaege: [{ titel: "Spielecafé Beispiel", begruendung: "Spielfläche vorhanden (Test)" }, { titel: "Vereinsraum Beispiel", begruendung: "kostenlos (Test)" }], quellen: ["https://example.invalid/a", "https://example.invalid/b", "https://example.invalid/c", "https://example.invalid/d", "https://example.invalid/e"] }], laufend: [] };
    await save();
    const v = spVorlageOrt();
    const f = findings().find((x) => x.id === "mt-ms" && /Ort/.test(x.title));
    const l = f ? lsgVorbereitet(f) : null;
    const html = wissenInhalt(AUF_WISSEN.liste[0]);
    return { recherche: v.recherche, optionen: v.optionen.map((o) => o.n), claude: !!v.claude, l: l && (l.t || l.fehlt), html, orw: rechercheOderWissen("ort").map((b) => b.k) };
  }, day(5));
  expect(r.recherche).toBe(null);
  expect(r.claude).toBe(true);
  expect(r.optionen).toEqual(expect.arrayContaining(["Spielecafé Beispiel", "Vereinsraum Beispiel"]));
  expect(r.l).toMatch(/vorhandene Claude-Recherche/);
  expect(r.l).not.toMatch(/Rechercheauftrag für Claude\/ChatGPT liegt bei/);
  for (const s of ["Zusammenfassung", "Wichtigste Erkenntnisse", "Optionen", "Empfehlung", "Quellen (5)", "Aktualität", "Unsicherheit"]) expect(r.html).toContain(s);
  expect(r.orw).not.toContain("vorlage"); // kein Kopierauftrag
  expect(g.errors).toEqual([]);
});

test("§23/§24/§25 Agent: veraltetes Lagebild als Momentaufnahme mit UTC, aktuelle Zahlen daneben; Eingang gegliedert; Sicherheitshinweise zusammengeführt; Entlastung getrennt nach Art", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate(() => {
    window.VL_AGENT_URL = "http://127.0.0.1:9/agent";
    const now = Date.now();
    AGENT.status = { einstellungen: { notaus: false, levels: {} }, bereiche: {}, stufen: [], stufenGrenze: 3, letzterLauf: now, gesundheit: { ok: true, checks: [] }, kontingent: { req: 1, writes: 1, runs: 1, exec: 0, grenzen: { anfragen: 2000, schreiben: 500, kostenlos: 100000 } }, aktionen: {} };
    const web = (id, n, tage) => ({ id, status: "offen", sev: 1, titel: "Sicherheit der Webseite verbessern: Startseite (" + n + ")", detail: "Kopfzeilen fehlen (Test)", created: now - tage * 864e5, area: "technik", action: { type: "hinweis" } });
    AGENT.items = [web("w1", 4, 6), web("w2", 3, 1), { id: "r1", status: "offen", sev: 1, titel: "Rechnung oder Beleg: „Invoice #1“", detail: "E-Mail von shop.example.invalid", quelle: "email", extern: true, created: now }, { id: "m1", status: "offen", sev: 1, titel: "Anfrage: Teilnahme Meetup", detail: "E-Mail von person.example.invalid", quelle: "email", extern: true, created: now }];
    AGENT.recent = [];
    AGENT.at = now;
    AUF.daten = { offen: [{ id: "x1", titel: "Ort finden", status: "wartet", statusName: "wartet", typ: "test", created: now, ausfuehrer: "agent" }], zuletzt: [], metrik7: {}, lagebild: { at: now - 30 * 3600e3, kurz: "17 offene Vorgänge, 2 Aufträge (Test)" }, wissen: [], autonomie: { tage7: { selbstErledigt: 1, routineErledigt: 5, claudeDelegiert: 1, claudeErfolgreich: 1, stufen: { vorbereitung: 2, belegteWirkung: 0 }, test: { erfolgreich: 9 }, uebersprungen: 1, fehlgeschlagen: 0 } } };
    AUF.at = now;
    agentPaint("", false);
  });
  await expect(page.locator("#agEinSum")).toBeVisible();
  await expect(page.locator("details.agein")).not.toHaveCount(0);
  // zwei Sicherheitsmeldungen → eine Karte mit Verlauf
  await expect(page.locator(".agverl")).toHaveCount(1);
  await expect(page.locator(".agverl")).toContainText("Erstmals erkannt");
  await expect(page.locator(".agverl")).toContainText("verändert (4 → 3 Befunde)");
  await expect(page.locator("#mg-agE-technik .agverl")).toHaveCount(1); // technischer Hinweis, keine Entscheidung
  await expect(page.locator("#mg-agE-beleg")).toContainText("Invoice #1");
  await expect(page.locator("#mg-agE-extern")).toContainText("Teilnahme Meetup");
  await expect(page.locator("#mg-agE-entscheidung")).toHaveCount(0);
  const html = await page.evaluate(() => auftraegeHtml());
  expect(html).toMatch(/Momentaufnahme/);
  expect(html).toMatch(/UTC\)/);
  expect(html).toMatch(/historisch, nicht der aktuelle Stand/);
  expect(html).toMatch(/Jetzt \(.*\): 1 offener Auftrag · 4 offen im Eingang/);
  expect(html).toMatch(/Dir abgenommen \(7 Tage\)/);
  expect(html).toMatch(/data-entl="test"/);
  expect(html).toMatch(/Tests \(kein Geschäftsnutzen\)/);
  expect(g.errors).toEqual([]);
});

test("§19 Lernstand: Kurzfassung nennt die ehrlichen Stufen; App-Zusammenfassung zählt nur deine Auswertungen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => ({ html: (AUF.daten = { offen: [], zuletzt: [], metrik7: {}, lernen: { kurz: "Agent-Maßnahmen: 6 geprüft – 0 nachweislich wirksam, 0 nachweislich unwirksam, 0 umgesetzt, noch nicht bewertbar, 6 nicht umgesetzt, 0 keine Datengrundlage · 6 frühere Bewertung(en) „unwirksam“ korrigiert (Umsetzung nie belegt)" } }, auftraegeHtml()) }));
  expect(r.html).toMatch(/6 nicht umgesetzt/);
  expect(r.html).toMatch(/korrigiert/);
  expect(g.errors).toEqual([]);
});

test("Navigation und bestehende Freigaben bleiben nach dem Update unverändert (Start – Aufgaben – Insta – KI-Chat – Mehr)", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const n = await page.evaluate(() => [...document.querySelectorAll("nav button")].map((b) => b.textContent.trim()));
  expect(n).toEqual(["Start", "Aufgaben", "Insta", "KI-Chat", "Mehr"]);
  expect(await freigabe(page, "kat.wissen")).toBe(true);
  const r = await page.evaluate(async () => {
    await save();
    const vor = JSON.stringify(liveGrants().map((x) => [x.action, x.until, x.max, x.per]));
    await managementLauf({ by: "manuell", force: true });
    return { vor, nach: JSON.stringify(liveGrants().map((x) => [x.action, x.until, x.max, x.per])) };
  });
  expect(r.nach).toBe(r.vor); // Laufzeit, Grenzen und Inhalt unverändert
  await nav(page, "more");
  expect(g.errors).toEqual([]);
});
