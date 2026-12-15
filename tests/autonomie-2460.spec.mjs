// Version 2.46.0 (Entwicklungsauftrag des Gründers vom 15.12.2026): Fehlerkreislauf, ehrliche Laufergebnisse, Einordnung,
// Überblick. Prüfszenarien aus §36 mit KÜNSTLICHEN Daten (Musterstadt, example.invalid). Szenarien, die bereits an anderer
// Stelle geprüft werden, sind dort benannt (historisches Datum, GitHub-Mail, nicht umgesetzt ≠ unwirksam, Datenschutz der
// Störungsmeldung, VL-Test-Icon).
import { test, expect } from "@playwright/test";
import { guard, open, nav } from "./helpers.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const freigabe = (page, k) => page.evaluate((k) => addGrant(k, addDays(today(), 30), 20).ok, k);

test("§36.1–4 Teilfehler: Schritt-Ausnahme → „teilweise“ mit Fehlertext; Wiederholung nicht gesperrt und ohne Doppelarbeit; Fehler erkannt, interne Reparatur bekannt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  expect(await freigabe(page, "kat.fristen")).toBe(true);
  const r = await page.evaluate(async (m3) => {
    S.tasks = [{ id: "a1", title: "Raumliste für Musterstadt aktualisieren", prio: "mittel", area: "Meetup", due: m3, done: false, updatedAt: Date.now() }];
    await save();
    const orig = findRepairs;
    findRepairs = () => {
      throw new TypeError("Testfehler im Schritt");
    };
    const A = await managementLauf({ by: "manuell", force: true });
    findRepairs = orig;
    const lastA = await kvGet("lauf-last");
    const katNachA = ACTIONS.filter((a) => a.name === "kat.fristen" && a.ok && /\(1 geändert\)/.test(a.detail)).length;
    const B = await laufBeimStart("start"); // nach Fehler: keine 6-Stunden-Sperre
    const katNachB = ACTIONS.filter((a) => a.name === "kat.fristen" && a.ok && /\(1 geändert\)/.test(a.detail)).length;
    const scan = incidentScan().find((f) => f.key === "err:lauf.fehler");
    await incidentUpdate();
    const it = INC.items["err:lauf.fehler"];
    return { art: A.art, fehler: A.fehler.map((f) => f.t + ": " + f.d), lastFehler: lastA.fehler, zeile: laufZeile(A), bGesperrt: !!B.gesperrt, bArt: B.art, katNachA, katNachB, scan: !!scan, intern: it && it.intern, stufe: it && incidentStufe(it).k, log: LOG.some((e) => e.code === "lauf.fehler" && /Datenreparatur: Testfehler im Schritt/.test(e.msg)) };
  }, day(-3));
  expect(r.art).toBe("teilweise");
  expect(r.fehler).toEqual(["Datenreparatur: Testfehler im Schritt"]);
  expect(r.lastFehler).toBe(1);
  expect(r.zeile).toContain("Teilweise erfolgreich");
  expect(r.zeile).not.toMatch(/fehlgeschlagen:\s*$/);
  expect(r.bGesperrt).toBe(false);
  expect(r.katNachA).toBe(1);
  expect(r.katNachB).toBe(1); // die bereits neu geordnete Frist wird nicht noch einmal geändert
  expect(r.bArt).not.toBe("fehler");
  expect(r.scan).toBe(true);
  expect(r.intern).toContain("fehlende Arbeit fort");
  expect(r.stufe).toBe("intern");
  expect(r.log).toBe(true);
  expect(g.errors).toEqual([]);
});

test("§36.5–8 Unbekannter Fehler → vollständiger Auftrag; kein Doppelauftrag; unvollständige und unwirksame Rückmeldung von Claude gelten nicht als behoben", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const t0 = Date.now();
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden");
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden");
    const u1 = await incidentUpdate(t0);
    const u2 = await incidentUpdate(t0 + 60e3); // gleicher Fehler, gleich danach: kein zweiter Auftrag
    const al = await incidentAlarms(t0 + 60e3);
    const a = al.find((x) => x.art === "err");
    const id = a.id;
    // unvollständig: ohne Zweig und Testergebnis
    await incidentAck({ ok: true, summary: id + ": erledigt" }, t0 + 120e3);
    const it = INC.items["err:render"];
    const unv = { stufe: it.ack.stufe, fehlt: it.ack.fehlt, k: incidentStufe(it, t0 + 120e3).k };
    // vollständige Rückmeldung, aber der Fehler tritt weiter auf → nie „behoben“ ohne Funktionsprüfung
    await incidentAck({ ok: true, summary: id + ": Ursache gefunden; Zweig claude/stoerung-" + id + "; Tests: 412 bestanden, 0 fehlgeschlagen; Regressionstest: tests/render-2460.spec.mjs" }, t0 + 180e3);
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden");
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden");
    await incidentUpdate(t0 + 240e3);
    return { s1: u1.sent.length, s2: u2.sent.length, keys: Object.keys(a.auftrag).sort(), grenzen: a.auftrag.grenzen, abschluss: a.auftrag.abschluss, unv, korr: INC.items["err:render"].ack ? INC.items["err:render"].ack.stufe : null, behoben: !!INC.items["err:render"].resolvedAt, kNach: incidentStufe(INC.items["err:render"], t0 + 240e3).k };
  });
  expect(r.s1).toBe(1);
  expect(r.s2).toBe(0);
  expect(r.keys).toEqual(["abschluss", "anforderungen", "bisherigeVersuche", "diagnose", "erwartet", "fehlerkennung", "grenzen", "komponente", "prioritaet", "regressionstests", "tatsaechlich", "version", "versionAktuell", "wiederkehrend", "zeitpunkt", "zusammenhang"]);
  expect(r.grenzen).toContain("nie mergen"); // §36.20: Veröffentlichung bleibt beim Gründer
  expect(r.abschluss).toContain("Funktionsprüfung");
  expect(r.unv.stufe).toBe("unvollstaendig");
  expect(r.unv.fehlt.join(" ")).toContain("Zweig claude/stoerung-");
  expect(r.unv.k).toBe("unvollstaendig");
  expect(r.korr).toBe("korrektur");
  expect(r.behoben).toBe(false);
  expect(r.kNach).toBe("pruefen");
});

test("§36.9/10 Widerruf und Not-Aus während des Laufs: die nächste Aktion wird nicht mehr ausgeführt", async ({ page }) => {
  await open(page);
  expect(await freigabe(page, "kat.fristen")).toBe(true);
  const r = await page.evaluate(async ([m3]) => {
    const neu = () => [
      { id: "b1", title: "Testaufgabe überfällig Musterstadt", prio: "mittel", area: "Test", due: m3, done: false, updatedAt: Date.now() },
      { id: "b2", title: "Testaufgabe hoch ohne Frist", prio: "hoch", area: "Test", due: "", done: false, updatedAt: Date.now() },
    ];
    const orig = act;
    const lauf = async (stoerung) => {
      S.tasks = neu();
      await save();
      act = async (...a) => {
        const x = await orig(...a);
        if (a[0] === "kat.fristen") stoerung();
        return x;
      };
      try {
        return await managementLauf({ by: "manuell", force: true });
      } finally {
        act = orig;
      }
    };
    const W = await lauf(() => {
      for (const gr of liveGrants()) revokeGrant(gr.id);
    });
    addGrant("kat.fristen", addDays(today(), 30), 20);
    const N = await lauf(() => {
      AGENT.status = { einstellungen: { notaus: true } };
    });
    AGENT.status = null;
    return { wKat: W.erledigt.filter((x) => x.kat).length, wBl: W.blockiert.map((b) => b.d), wArt: W.art, nKat: N.erledigt.filter((x) => x.kat).length, nBl: N.blockiert.map((b) => b.d), nArt: N.art };
  }, [day(-3)]);
  expect(r.wKat).toBe(1);
  // alle übrigen Fristen-Lösungen dieses Laufs werden blockiert (mindestens eine)
  expect(r.wBl.length).toBeGreaterThanOrEqual(1);
  expect([...new Set(r.wBl)]).toEqual(["Kategorie-Freigabe während des Laufs widerrufen – nicht ausgeführt"]);
  expect(r.wArt).toBe("teilweise");
  expect(r.nKat).toBe(1);
  expect(r.nBl.length).toBeGreaterThanOrEqual(1);
  expect([...new Set(r.nBl)]).toEqual(["Not-Aus während des Laufs eingeschaltet – nicht ausgeführt"]);
  expect(r.nArt).toBe("teilweise");
});

test("§36.11/12 Geräteabhängige Aufträge: bei Not-Aus nicht abgeholt; veraltete, doppelte und unbekannte nie ausgeführt", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const now = Date.now();
    const G = new Set();
    const p = [
      auftragAppPruefen({ id: "x1", art: "ueberfaellige_aufgaben", created: now - 8 * 864e5 }, G, now),
      auftragAppPruefen({ id: "x2", art: "ueberfaellige_aufgaben", created: now - 3600e3 }, G, now),
      auftragAppPruefen({ id: "x3", art: "ueberfaellige_aufgaben", created: now - 60e3 }, G, now),
      auftragAppPruefen({ id: "x4", art: "datei_loeschen", created: now }, G, now),
    ];
    let geholt = 0;
    const oc = agentCall;
    agentCall = async () => (geholt++, { auftraege: [] });
    const ou = window.VL_AGENT_URL;
    window.VL_AGENT_URL = "https://agent.example.invalid";
    AGENT.status = { einstellungen: { notaus: true } };
    await kvPut("auftrag-app-at", 0);
    const n = await auftraegeAppAusfuehren(S, now);
    AGENT.status = null;
    agentCall = oc;
    window.VL_AGENT_URL = ou;
    return { p, n, geholt };
  });
  expect(r.p[0]).toContain("veraltet");
  expect(r.p[1]).toBe("");
  expect(r.p[2]).toBe("doppelt im selben Abruf");
  expect(r.p[3]).toBe("unbekannte Auftragsart");
  expect(r.n).toBe(0);
  expect(r.geholt).toBe(0);
});

test("§36.16/17 Belege: Rechnung + Zahlung = ein Vorgang, eine gebündelte Rückfrage, keine zweite Ausgabe; Kennzahlen ohne Doppelzählung (Fristen ordnen ≠ Geschäftsarbeit)", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const d = today();
    S.belege = [
      cleanBeleg({ id: "be-1", quelle: "email", ref: "m1", titel: "Ihre Rechnung Nr. RE-48213 von Musterhost", von: "musterhost.example.invalid", kategorie: "rechnung", datum: d, erstellt: 1, zustand: "entwurf" }),
      cleanBeleg({ id: "be-2", quelle: "email", ref: "m2", titel: "Zahlungsbestätigung Rechnung Nr. RE-48213", von: "musterhost.example.invalid", kategorie: "rechnung", datum: d, erstellt: 2, zustand: "entwurf" }),
      cleanBeleg({ id: "be-3", quelle: "email", ref: "m3", titel: "Rechnung Nr. RE-99120 Musterdruck", von: "musterdruck.example.invalid", kategorie: "rechnung", datum: d, erstellt: 3, zustand: "entwurf" }),
    ];
    const B = belegBuendel();
    // Rechnung übernommen → Zahlungsbestätigung darf keine zweite Ausgabe werden
    S.belege[0].zustand = "uebernommen";
    const doppelt = belegZuFin(S.belege[1], { art: "ausgabe", betrag: 12, datum: d, status: "bezahlt" });
    // Kennzahlen: jede Handlung genau einmal
    ACTIONS = [
      { at: Date.now(), name: "kat.fristen", by: "auto", ok: true, detail: "x (1 geändert)" },
      { at: Date.now(), name: "kat.entwuerfe", by: "auto", ok: true, detail: "x (1 geändert)" },
      { at: Date.now(), name: "fin.entwurf", by: "auto", ok: true, detail: "" },
      { at: Date.now(), name: "snapshot.auto", by: "auto", ok: true, detail: "" },
      { at: Date.now(), name: "task.edit", by: "gruender", ok: true, detail: "" },
    ];
    const K = kennzahlen10(null).v;
    const E = entlastung(null).Z;
    return { paare: B.paare.length, sicher: B.paare[0] && B.paare[0].sicher, vorgaenge: B.vorgaenge, offen: B.offen, frage: B.frage, doppelt, K, geschaeft: E.geschaeft, intern: E.intern };
  });
  expect(r.paare).toBe(1);
  expect(r.sicher).toBe(true);
  expect(r.offen).toBe(3);
  expect(r.vorgaenge).toBe(2);
  expect(r.frage).toMatch(/^Für 2 offene Vorgänge fehlen: .*Betrag \(2×\)/);
  expect(r.doppelt.ok).toBe(false);
  expect(r.doppelt.error).toContain("Keine zweite Ausgabe");
  expect(r.geschaeft).toBe(1); // nur „Entwürfe aufräumen“; Fristen neu ordnen ist interne Organisation
  expect(r.intern).toBe(2);
  expect(r.K).toMatchObject({ routine: 1, intern: 2, geschaeft: 1, eingriffe: 1, tests: null, delegiert: null, claudeFertig: null, wirksam: null });
});

test("§13/§25 Einordnung: Aufgaben (selbst, Entwurf, Wissen, Recherche, Abhängigkeit, nur du; geschützte Fristen) und Entscheidungsarten", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    S.memory.push({ id: "w1", cat: "Marketing", title: "Zielgruppe Musterstadt", text: "Zielgruppe sind Zugezogene in Musterstadt zwischen 25 und 45", status: "confirmed", active: true, private: false, date: today(), createdAt: 1, updatedAt: 1 });
    const t = (id, title, extra = {}) => ({ id, title, prio: "mittel", area: "Test", due: "", done: false, updatedAt: 1, ...extra });
    S.tasks = [
      t("c1", "Umsatzsteuer-Voranmeldung beim Finanzamt abgeben"),
      t("c2", "Rechnung der Druckerei bezahlen"),
      t("c3", "Locations für das Meetup in Musterstadt vergleichen"),
      t("c4", "Instagram-Beitrag zur Ankündigung schreiben"),
      t("c5", "Zielgruppe Musterstadt Zugezogene festhalten"),
      t("c6", "Aufgabenliste priorisieren"),
      t("c7", "Folgeschritt nach dem Vergleich", { after: "c3" }),
      t("c8", "Preismodell festlegen", { decision: true }),
    ];
    const E = Object.fromEntries(S.tasks.map((x) => [x.id, aufgabeEinordnen(x)]));
    const D = [{ title: "Berechtigung: Kategorie X" }, { title: "Rückfrage: Gilt „Test“ auch für die neue Kunden-App?" }, { title: "Entscheidung: Ort", a: "decOpen" }, { title: "Beitrag mit Prüfhinweis: X", a: "stOpenNext" }].map(entscheidungArt);
    return { E: Object.fromEntries(Object.entries(E).map(([k, v]) => [k, v.art + (v.geschuetzt ? "!" : "")])), D, Z: aufgabenEinordnung().geschuetzt };
  });
  expect(r.E).toEqual({ c1: "nurdu!", c2: "nurdu", c3: "recherche", c4: "entwurf", c5: "wissen", c6: "selbst", c7: "abhaengig", c8: "nurdu" });
  expect(r.D).toEqual(["freigabe", "info", "strategisch", "freigabe"]);
  expect(r.Z).toBe(1);
});

test("§16/§20 Fertige Überarbeitung: unbestätigter Anmeldeweg entfernt, Übernahme nur durch dich, bleibt Entwurf, Rückgängig-Punkt; keine Erweiterung der Freigabe", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const vorher = await page.evaluate(() => JSON.stringify(GRANTABLE));
  await page.evaluate(async (d2) => {
    S.studio.brand = { ...S.studio.brand, region: "Musterstadt", signup: "Registrierung über die Test-Website", signupStatus: "offen", colorsConfirmed: true };
    const p = makePost({ date: d2, pillar: "tipps", type: "einzelbild", title: "Ruhiger Abend", slides: [{ template: "frage", title: "Frage" }], caption: "Ein ruhiger Abend in kleiner Runde ist oft der beste Anfang für gute Gespräche. Registrierung über die Test-Website." }, "ki");
    S.studio.posts.push(p);
    await save();
  }, day(5));
  await nav(page, "studio");
  await expect(page.locator("#stRevisionen")).toContainText("Überarbeitete Fassungen bereit (1)");
  await expect(page.locator("#stRevisionen")).toContainText("Entfernt: „Registrierung über die Test-Website.“");
  await page.click('#stRevisionen [data-a="stRevOk"]');
  await expect(page.locator("#toast")).toContainText("Überarbeitung übernommen");
  const r = await page.evaluate(async () => {
    const p = S.studio.posts.find((x) => x.title === "Ruhiger Abend");
    const undo = (await kvGet("undo")) || [];
    return { caption: p.caption, status: p.status, hint: p.hints.some((h) => h.includes("als Tatsache")), undo: JSON.stringify(undo).includes("Überarbeitung"), grants: JSON.stringify(GRANTABLE), rest: ueberarbeitungen().length };
  });
  expect(r.caption).toBe("Ein ruhiger Abend in kleiner Runde ist oft der beste Anfang für gute Gespräche.\n\nMehr auf vivalink.me.");
  expect(r.status).toBe("entwurf");
  expect(r.hint).toBe(false);
  expect(r.rest).toBe(0);
  expect(r.grants).toBe(vorher); // §36.19 keine Erweiterung der Berechtigungen
  expect(g.errors).toEqual([]);
});

test("§26/§27/§36.18 Diagnosebericht und Überblick ohne private Inhalte; „unbekannt“ statt erfundener Zahlen", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    S.tasks = [{ id: "p1", title: "GEHEIM-AUFGABE Vertrag Musterfirma", prio: "hoch", area: "Test", due: today(), done: false, updatedAt: 1 }];
    S.memory.push({ id: "p2", cat: "Finanzen", title: "GEHEIM-NOTIZ", text: "Kontostand 12345 Euro info@example.invalid", status: "confirmed", active: true, date: today(), createdAt: 1, updatedAt: 1 });
    logEvent("error", "render", "Fehler in Ansicht");
    await save();
    const t = await diagnoseBericht(null);
    const P = persUebersicht(null);
    const C = claudeAbhaengigkeit();
    return { t, P, C };
  });
  expect(r.t).toContain("Vivalink Management AI");
  expect(r.t).toContain("Kennzahlen (7 Tage)");
  expect(r.t).toContain("Durch Claude abgeschlossen unbekannt");
  expect(r.t).not.toMatch(/GEHEIM|12345|example\.invalid|Musterfirma/);
  expect(r.P.inBearbeitung).toBe(null);
  expect(r.P.entscheidung).toBeGreaterThanOrEqual(0);
  expect(r.C.persoenlich).toBe("nicht messbar");
});

test("Oberfläche 2.46: Überblick, 10 Kennzahlen, Entscheidungsarten und Aufgaben-Einordnung sichtbar", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate(async () => {
    S.tasks = [{ id: "u1", title: "Umsatzsteuer-Voranmeldung beim Finanzamt abgeben", prio: "hoch", area: "Finanzen", due: addDays(today(), 5), done: false, updatedAt: 1 }];
    S.studio.brand = { ...S.studio.brand, signup: "Registrierung über die Test-Website", signupStatus: "offen" };
    await save();
    render();
  });
  await expect(page.locator('#decide [data-art="info"] .dec-art')).toHaveText("Nur du weißt es");
  await page.evaluate(() => taskForm(S.tasks[0]));
  await expect(page.locator("#t-art")).toContainText("nur durch dich");
  await expect(page.locator("#t-art")).toContainText("geschützte Frist");
  await page.evaluate(() => {
    close();
    document.getElementById("app").insertAdjacentHTML("beforeend", persUebersichtHtml(null) + kennzahlen10Html(null));
  });
  await expect(page.locator("#persUebersicht [data-pu]")).toHaveCount(5);
  await page.click("#kz10 summary");
  await expect(page.locator("#kz10 [data-kz]")).toHaveCount(10);
  await expect(page.locator('#kz10 [data-kz="tests"] b')).toHaveText("unbekannt");
  expect(g.errors).toEqual([]);
});
