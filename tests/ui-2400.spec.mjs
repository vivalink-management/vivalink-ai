// Version 2.40.0: Handlungsschwerpunkte statt Einzelbefunde, Phasen mit konkreten Belegen, Lösungsentwicklung
// (Entscheidungsvorlage statt „Angabe fehlt“), Statusstufen (angefordert/entwickelt/erledigt/wirksam), Nutzergewinnungsplan,
// Instagram-Prüfung vor dem Verschieben, Lernen, datensparsame Agent-Zusammenfassung (aus), Darstellungsdiagnose.
// Nur künstliche Daten (Musterstadt).
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";
import * as ZF from "../server/zusammenfassung.mjs";
import { LAENGE, maxTokens, estimateChat, MAX_TOKENS } from "../server/ki-core.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const T1 = "Was sind aktuell die fünf wichtigsten Maßnahmen für Vivalink, warum sind sie wichtig und welche davon kannst du vollständig selbstständig erledigen?";
const T1b = "Nenne mir die 5 wichtigsten Schritte für Vivalink im Moment – mit Begründung und was du komplett allein machen kannst.";
const T4 = "Entwickle eine konkrete Lösung für die aktuell wichtigsten Probleme von Vivalink und erledige alle möglichen Vorarbeiten selbstständig.";
const T5 = "Wie kann Vivalink ausgehend von aktuell null echten Registrierungen die ersten echten Nutzer in Musterstadt gewinnen? Entwickle einen konkreten Plan unter Berücksichtigung der aktuellen Unternehmensphase und meines begrenzten Budgets.";
const T5b = "Wie bekommen wir in Musterstadt die ersten richtigen Nutzer? Mach mir einen Plan, Budget ist knapp.";

/* Ausgangslagen: vor dem Start, App im Store (Markteinführung offen), Markt gestartet, nichts bekannt */
async function lage(page, art) {
  await page.evaluate(
    async ({ art, d }) => {
      const mem = (id, cat, title, text, date = d.m5) => ({ id, cat, title, text, status: "confirmed", active: true, private: false, date, createdAt: 1, updatedAt: 1 });
      const M = [mem("r1", "Strategie", "Startregion", "Vivalink startet zuerst in Musterstadt (Testangabe).")];
      if (art === "vor") M.push(mem("x1", "App", "Kunden-App Stand", "Die neue Kunden-App ist noch nicht veröffentlicht (Testangabe)."));
      if (art === "store") {
        M.push(mem("x1", "App", "Kunden-App Stand", "Die iOS-App ist im App Store, die öffentliche Markteinführung ist noch nicht erfolgt (Testangabe)."));
        AGENT.status = { appstore: { at: Date.now() - 3600e3, abfrage: "ok", gefunden: true, version: "1.0", versionDatum: d.m5 } };
      }
      if (art === "markt") M.push(mem("x1", "App", "Kunden-App Stand", "Die öffentliche Markteinführung der Kunden-App in Musterstadt ist erfolgt (Testangabe)."));
      if (art === "unbekannt") M.length = 0;
      M.push(mem("x3", "Ziele", "Operatives Ziel", ""));
      M.push(mem("f1", "Marketing", "Frühere Formularanmeldungen", "Über das frühere kostenlose Formular haben sich 40 Personen eingetragen (Testangabe)."));
      S.memory.push(...M);
      S.meetup = { date: d.p10, place: "", goal: "" };
      S.tasks = [
        { id: "a1", title: "Spiele für das Meetup besorgen", prio: "mittel", area: "Meetup", due: d.p5, done: false, updatedAt: Date.now() },
        { id: "a2", title: "Datenkonflikt in der Synchronisierung ansehen", prio: "hoch", area: "Technik", due: d.p3, done: false, updatedAt: Date.now() },
      ];
      await save();
      FIND_MEMO = null;
    },
    { art, d: { m5: day(-5), p3: day(3), p5: day(5), p10: day(10) } },
  );
}
const frage = (page, q) =>
  page.evaluate(async (q) => {
    const a = await assistantAnswer({ topic: null }, q);
    return { eng: a.engine, topic: a.topic, B: a.blocks, t: a.blocks.map((b) => b.t).join("\n") };
  }, q);

test("T1: Handlungsschwerpunkte statt Einzelbefunde – gebündelt, begründet, ehrliche Selbstständigkeit (auch umformuliert)", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await lage(page, "vor");
  for (const q of [T1, T1b]) {
    const r = await frage(page, q);
    expect(r.eng).toBe("lokal");
    expect(r.t).toMatch(/Handlungsschwerpunkte/);
    // Phase mit konkretem Beleg (Quelle, Zeitpunkt, Plattform, Bedeutung) statt Sammelbegriff
    expect(r.t).toMatch(/Belegt: Gedächtnis: „Kunden-App Stand“ \(bestätigt, Stand [\d.]+\), [\d.]+, Plattform nicht genannt: /);
    expect(r.t).not.toMatch(/Agent-Überwachung oder bestätigtes Gedächtnis/);
    // Meetup-Punkte sind EIN Schwerpunkt (Ort fehlt + Spiele besorgen), nicht mehrere Maßnahmen
    const meet = r.B.filter((b) => /^\d\. [^–]*Meetup/.test(b.t));
    expect(meet.length).toBe(1);
    // ab 2.43: Umfang steht in den aufklappbaren Einzelheiten direkt unter dem Schwerpunkt
    const iM = r.B.indexOf(meet[0]);
    const iN = r.B.findIndex((b, j) => j > iM && /^\d\. /.test(b.t));
    const zuM = r.B.slice(iM, iN < 0 ? undefined : iN).map((b) => b.t).join("\n");
    expect(zuM).toMatch(/Umfasst: .*Spiele für das Meetup besorgen/);
    for (const re of [/Zielergebnis: /, /Erledige ich selbst: /, /Bereite ich nur vor: /, /Braucht dich: /]) expect(zuM).toMatch(re);
    // Veröffentlichung vor Technik; technisches Detail ohne Datenverlust steht nicht vorn
    const nr = (re) => r.B.findIndex((b) => /^\d\. /.test(b.t) && re.test(b.t));
    expect(nr(/Veröffentlichung der Kunden-App/)).toBeGreaterThanOrEqual(0);
    if (nr(/Technik|Stabilität/) >= 0) expect(nr(/Technik|Stabilität/)).toBeGreaterThan(nr(/Veröffentlichung der Kunden-App/));
    expect(r.t).toMatch(/Bestätigt: Startregion Musterstadt \(Quelle: /);
    expect(r.t).toMatch(/Warum: /);
    expect(r.t).toMatch(/Was ich vollständig selbstständig erledigen kann/);
    // nie mehr als 5 Schwerpunkte, nichts erfunden
    expect(r.B.filter((b) => /^[6-9]\. /.test(b.t))).toEqual([]);
    // Formularanmeldungen sind keine Nutzer
    expect(r.t).not.toMatch(/40 (Nutzer|Registrierungen|Anmeldungen)/);
  }
  expect(g.errors).toEqual([]);
});

test("Phasen: Store ≠ Markteinführung, Widerspruch wird benannt, Markt erst mit Beleg, unbekannt bleibt unbekannt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const R = {};
  for (const art of ["vor", "store", "markt", "unbekannt"]) {
    await page.evaluate(() => {
      S.memory = [];
      AGENT.status = null;
    });
    await lage(page, art);
    R[art] = await page.evaluate(() => {
      const p = kxPhase(S);
      const sp = kxSchwerpunkte(S, 5);
      return { id: p.id, name: p.name, belege: p.belege.join(" | "), w: p.widerspruch || [], titel: sp.liste.map((h) => h.titel), live: kundenAppLive() };
    });
  }
  expect(R.vor.id).toBe("vor_start");
  expect(R.vor.live).toBe(false);
  expect(R.store.id).toBe("store");
  expect(R.store.name).toMatch(/Markteinführung nicht bestätigt/);
  expect(R.store.belege).toMatch(/Hintergrund-Agent: öffentliche App-Store-Abfrage \(Apple, Land DE\), [\d.]+, iOS: /);
  expect(R.store.titel.join(" ")).toMatch(/Markteinführung in Musterstadt vorbereiten/);
  expect(R.markt.id).not.toMatch(/vor_start|store|unbekannt/);
  expect(R.markt.live).toBe(true);
  // ein einzelnes Meetup-Datum macht noch keine Community- oder Wachstumsphase
  expect(R.markt.id).not.toMatch(/meetups|wachstum/);
  expect(R.unbekannt.id).toBe("unbekannt");
  expect(R.unbekannt.live).toBe(null);
  expect(g.errors).toEqual([]);
});

test("T4: Lösungsentwicklung – Entscheidungsvorlage Meetup-Ort, Rechercheauftrag ohne erfundene Orte, Stufen getrennt; Sammel-Übernahme mit Rückgängig", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await lage(page, "vor");
  const r = await frage(page, T4);
  expect(r.topic).toBe("lauf");
  expect(r.t).toMatch(/Lösungen entwickelt \(Entscheidung bei dir\)/);
  expect(r.t).toMatch(/Entscheidungsvorlage „Ort für das Meetup am [\d.]+ in Musterstadt“ anlegen/);
  expect(r.t).toMatch(/Wirkung nachgewiesen: noch keine/);
  const v = r.B.find((b) => b.k === "vorlage");
  expect(v.t).toMatch(/Nur Angaben mit Quelle; Unbekanntes als „unbekannt“ kennzeichnen, nichts schätzen/);
  // Vorlage enthält nur Ortsarten, keine erfundenen Namen, Preise oder Öffnungszeiten
  const vorl = await page.evaluate(() => spVorlageOrt(S));
  expect(vorl.optionen.length).toBeGreaterThanOrEqual(3);
  expect(JSON.stringify(vorl.optionen)).not.toMatch(/\d+[,.]?\d*\s*€|\b\d{1,2}[:.]\d{2}\s*Uhr|Straße/);
  // „Alle übernehmen“ legt die Vorlage an; Rückgängig stellt den Stand wieder her
  const u = await page.evaluate(async () => {
    const vor = S.dec.length;
    const fids = findings().filter((f) => lsgVorbereitet(f) && lsgVorbereitet(f).apply).map((f) => f.id);
    const res = await laufUebernehmen(fids);
    const nach = S.dec.filter((d) => !d.deleted && /Ort für das Meetup/.test(d.titel)).length;
    const zweitesMal = lsgVorbereitet(findings().find((f) => f.id === "mt-ms") || { id: "x" });
    S = clone(PREIMP.data);
    return { ok: res.ok, vor, nach, zurueck: S.dec.length, zweitesMal: zweitesMal ? zweitesMal.fehlt || "" : "" };
  });
  expect(u.ok).toBe(true);
  expect(u.nach).toBe(1);
  expect(u.zurueck).toBe(u.vor);
  // keine zweite Vorlage, solange eine offen ist
  if (u.zweitesMal) expect(u.zweitesMal).toMatch(/Entscheidungsvorlage „Ort für das Meetup.*“ liegt unter „Mehr › Entscheidungen“ bereit/);
  expect(g.errors).toEqual([]);
});

test("T5: Nutzergewinnungsplan beginnt bei null, ohne Formularanmeldungen und Testkonten, nur kostenlose Wege ohne bestätigtes Budget", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  for (const art of ["vor", "store"]) {
    await page.evaluate(() => {
      S.memory = [];
      AGENT.status = null;
    });
    await lage(page, art);
    for (const q of [T5, T5b]) {
      const r = await frage(page, q);
      expect(r.topic).toBe("nutzerplan");
      expect(r.t).toMatch(/Plan: die ersten echten Nutzer in Musterstadt/);
      expect(r.t).toMatch(/Nicht als Kundenbasis verwendet: frühere kostenlose Formularanmeldungen/);
      expect(r.t).toMatch(/Testkonten/);
      expect(r.t).not.toMatch(/\b40\b/);
      expect(r.t).toMatch(/Budget: nicht bestätigt – der Plan setzt nur auf kostenlose Wege/);
      expect(r.t).toMatch(/Zielwerte legst du fest/);
      // keine erfundenen Prognosen oder Beträge außer „0 €“
      expect(r.t.replace(/0 €/g, "")).not.toMatch(/\d+\s*(€|%|Nutzer|Registrierungen)/);
      expect(r.B.some((b) => b.k === "vorlage")).toBe(true);
    }
  }
  expect(g.errors).toEqual([]);
});

test("T6: Web-Prüfung zählt erst mit Ergebnis als erledigt (angefordert ≠ ausgeführt ≠ wirksam)", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await lage(page, "vor");
  const r = await page.evaluate(async () => {
    window.VL_AGENT_URL = "https://agent.example.invalid";
    AGENT.items = [{ id: "w1", status: "offen", titel: "Webseite: fehlerhafter Link" }];
    const out = {};
    agentCall = async () => ({ ok: true });
    await kvPut("lauf-web", 0);
    let R = await managementLauf({ by: "chat" });
    out.ohne = { erl: R.erledigt.map((e) => e.t), ang: R.angefordert.map((e) => e.t), text: laufBloecke(R).map((b) => b.t).join("\n") };
    agentCall = async () => ({ ok: true, jobs: [{ name: "webpruefung", ok: true, text: "3 Seiten geprüft, 0 Fehler" }] });
    await kvPut("lauf-web", 0);
    AGENT.items = [{ id: "w1", status: "offen", titel: "Webseite: fehlerhafter Link" }]; // der Lauf lädt den Agent-Eingang neu
    R = await managementLauf({ by: "chat", force: true }); // gleicher Datenstand: ohne force meldet der Lauf „bereits erledigt“
    out.mit = { erl: R.erledigt.map((e) => e.t + " " + e.d), ang: R.angefordert.length, wirksam: R.wirksam.length };
    agentCall = async () => ({ ok: true, jobs: [{ name: "webpruefung", ok: false, art: "voruebergehend" }] });
    await kvPut("lauf-web", 0);
    AGENT.items = [{ id: "w1", status: "offen", titel: "Webseite: fehlerhafter Link" }]; // der Lauf lädt den Agent-Eingang neu
    R = await managementLauf({ by: "chat", force: true }); // gleicher Datenstand: ohne force meldet der Lauf „bereits erledigt“
    out.fehl = { erl: R.erledigt.filter((e) => /Webseite/.test(e.t)).length, tech: R.technisch.map((e) => e.d).join(" ") };
    return out;
  });
  expect(r.ohne.erl.filter((t) => /Webseite/.test(t))).toEqual([]);
  expect(r.ohne.ang.join(" ")).toMatch(/Webseiten-Prüfung durch den Agenten/);
  expect(r.ohne.text).toMatch(/Angefordert/);
  expect(r.mit.erl.join(" ")).toMatch(/Webseite durch den Hintergrund-Agenten erneut geprüft.*3 Seiten geprüft, 0 Fehler/);
  expect(r.mit.ang).toBe(0);
  expect(r.mit.wirksam).toBe(0); // Ausführen belegt keine Wirkung
  expect(r.fehl.erl).toBe(0);
  expect(r.fehl.tech).toMatch(/nicht als erledigt gezählt/);
  expect(g.errors).toEqual([]);
});

test("T7: Darstellungsdiagnose misst den echten Startseiten-Titel auch aus „Mehr“ und meldet ohne Messung keinen Erfolg", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    tab = "more";
    render();
    const D = darstellung(document, window);
    const nachher = tab;
    const N = darstellungMessen(document, window, null, "Test");
    tab = "home";
    render();
    const v = dsVergleich(document);
    const zeilen = document.querySelectorAll("#dsVergleich .dsv").length;
    return { gem: D.gemessen, ort: D.ort, titel: D.titel, nachher, text: darstellungText(D), nGem: N.gemessen, nU: N.ursachen.map((u) => u.k + ":" + u.t), v, zeilen };
  });
  expect(r.gem).toBe(true);
  expect(r.ort).toMatch(/^Startseite/);
  expect(r.titel).not.toBe("nicht gefunden");
  expect(r.nachher).toBe("more");
  expect(r.text.join("\n")).toMatch(/- Gemessen: ja, Startseite/);
  expect(r.nGem).toBe(false);
  expect(r.nU.join("\n")).toMatch(/^bad:Messung nicht möglich/);
  expect(r.nU.some((u) => u.startsWith("ok:"))).toBe(false);
  expect(r.v).toBe(true);
  expect(r.zeilen).toBe(5);
  // Vergleich beenden entfernt die Zeilen wieder
  await page.click('[data-a="dsEnde"]');
  await expect(page.locator("#dsVergleich")).toHaveCount(0);
  expect(g.errors).toEqual([]);
});

test("Instagram: veraltete Entwürfe werden vor dem Verschieben geprüft (Phase, Belege, Wiederholung, Inhalt)", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await lage(page, "vor");
  const r = await page.evaluate(
    async (d) => {
      S.studio.settings.days = [0, 1, 2, 3, 4, 5, 6];
      const P = (id, title, caption, pillar) => ({ id, title, hook: title, caption, pillar, kind: "tipps", type: "karussell", status: "entwurf", date: d.m3, time: "18:00", slides: [], createdAt: 1, updatedAt: 1 });
      S.studio.posts.push(
        P("g1", "Drei Wege, beim Kaffee ins Gespräch zu kommen", "Ein offenes Lächeln, eine einfache Frage zum Ort und echtes Zuhören – so beginnen Gespräche ganz ohne Druck. Welche Erfahrung hast du gemacht?", "tipps"),
        P("g2", "Jetzt die App herunterladen", "Lade dir jetzt die Vivalink App im App Store herunter und registriere dich – über 500 Mitglieder warten schon auf dich!", "sofunktionierts"),
        P("g3", "Kurz", "Hallo!", "community"),
      );
      await save();
      FIND_MEMO = null;
      const f = findings().find((x) => x.id === "ig-alt");
      const vb = lsgVorbereitet(f);
      const n = vb.apply(S);
      const by = (id) => S.studio.posts.find((p) => p.id === id);
      return { t: vb.t, n, g1: [by("g1").date, by("g1").pruefen || ""], g2: by("g2").pruefen || "", g2d: by("g2").date, g3: by("g3").pruefen || "", st: [by("g2").status, by("g3").status] };
    },
    { m3: day(-3) },
  );
  expect(r.t).toMatch(/nicht verschoben, sondern zur Überarbeitung markiert/);
  expect(r.g1[0] > day(0)).toBe(true); // geprüfter Entwurf bekommt einen freien Termin
  expect(r.g1[1]).toBe("");
  expect(r.g2).toMatch(/unbestätigt|passt nicht zur Phase/);
  expect(r.g2d).toBe(day(-3)); // nicht blind verschoben
  expect(r.g3).toMatch(/zu wenig eigener Inhalt/);
  expect(r.st).toEqual(["entwurf", "entwurf"]); // nichts gelöscht oder veröffentlicht
  expect(g.errors).toEqual([]);
});

test("Ziel-Vorschlag: leeres operatives Ziel → begründeter, unbestätigter Vorschlag im KI-Kontext", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await lage(page, "vor");
  const r = await page.evaluate(() => kiZiele(S).map((b) => b.t).join("\n"));
  expect(String(r)).toMatch(/Vorschlag der App \(UNBESTÄTIGT/);
  expect(String(r)).not.toMatch(/nichts ergänzen/);
  expect(g.errors).toEqual([]);
});

test("Lernen: bewährte Maßnahmen, wiederkehrende Bereiche und liegengebliebene Aufgaben nur aus echten Daten", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const leer = await page.evaluate(() => lernErkenntnisse(S).map((e) => e.k));
  expect(leer).not.toContain("bewaehrt");
  const r = await page.evaluate((d) => {
    S.tasks.push({ id: "w1", title: "Meetup in lokaler Gruppe ankündigen", area: "Meetup", done: true, measure: { outcome: "wirksam" }, updatedAt: 1 }, { id: "o1", title: "Alte Aufgabe", area: "Verwaltung", due: d, done: false, updatedAt: 1 });
    return lernErkenntnisse(S).map((e) => e.k + ":" + e.t);
  }, day(-30));
  expect(r.join("\n")).toMatch(/bewaehrt:Bewährt \(deine Auswertung\): „Meetup in lokaler Gruppe ankündigen“/);
  expect(r.join("\n")).toMatch(/liegen:1 Aufgabe ist seit über 21 Tagen überfällig/);
  expect(g.errors).toEqual([]);
});

/* ab 2.41: Zusammenfassung v2 – nur Kategorien, Zahlen, Daten; der Server lehnt jede Abweichung vollständig ab */
const zfKv = () => {
  const m = new Map();
  return {
    m,
    getMeta: async (k, now = Date.now()) => {
      const e = m.get(k);
      return e && (!e.exp || e.exp > now) ? { v: e.v } : null;
    },
    putMeta: async (k, v, exp) => void m.set(k, { v, exp: exp || 0 }),
  };
};
test("Agent-Zusammenfassung v2 (aus): App baut nur Kategorien; Server lehnt jedes fremde Feld ab, ist aus, Widerruf löscht, alte Freigaben wirken nicht", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await lage(page, "vor");
  const z = await page.evaluate(() => {
    S.tasks.push({ id: "s1", title: "Rechnung 120 € an info@example.invalid schicken", prio: "hoch", area: "Finanzen", due: today(), done: false, updatedAt: 1 });
    S.memory.push({ id: "geheim", cat: "Privat", title: "Privates", text: "Streng vertraulich XYZ", status: "confirmed", active: true, private: true, createdAt: 1, updatedAt: 1 });
    return zfBauen(S, Date.now(), 0);
  });
  const js = JSON.stringify(z);
  // keine freien Texte: weder Aufgabentitel noch Gedächtnis, Beträge, E-Mail-Adressen
  // Zeitstempel „erstellt“ ausgenommen (eine Millisekundenzahl kann zufällig „120“ enthalten – war unzuverlässig); Beträge als eigene Zahl
  const ohneZeit = JSON.stringify({ ...z, erstellt: 0 });
  expect(ohneZeit).not.toMatch(/Streng vertraulich|example\.invalid|(?<![\d.-])120(?![\d-])|Rechnung|Spiele|Datenkonflikt|Formular/);
  expect(Object.keys(z).sort()).toEqual(["aktualitaet", "aufgaben", "epoche", "erstellt", "fristen", "kennzahlen", "marketing", "massnahmen", "meetup", "phase", "region", "schwerpunkte", "v", "zaehler", "ziele"].sort());
  expect(z.v).toBe(2);
  expect(z.phase).toBe("vor_start");
  expect(z.region).toEqual({ name: "Musterstadt", bestaetigt: true });
  expect(z.fristen.every((f) => Object.keys(f).sort().join() === "datum,kategorie,prioritaet")).toBe(true);
  expect(z.aufgaben.find((a) => a.kategorie === "finanzen").offen).toBe(1);
  // Formularanmeldungen sind keine Registrierungen: ohne bestätigte Kennzahl bleibt der Wert leer (nicht 40, nicht 0)
  expect(z.kennzahlen.registrierungenEcht).toBe(null);
  expect(z.meetup).toEqual({ datum: day(10), ortBekannt: false });
  // Vom Server unverändert angenommen (gleiche Kategorien in App und Agent)
  const ok = ZF.pruefeZusammenfassung(z);
  expect(ok.fehler || "").toBe("");
  expect(ok.ok).toBe(true);
  // Ablehnung des GANZEN Objekts bei fremden Feldern oder freien Texten
  expect(ZF.pruefeZusammenfassung({ ...z, gedaechtnis: "Geheim" }).ok).toBe(false);
  expect(ZF.pruefeZusammenfassung({ ...z, fristen: [{ kategorie: "finanzen", datum: day(1), prioritaet: "hoch", titel: "Zahlung 50 €" }] }).fehler).toMatch(/unbekanntes Feld/);
  expect(ZF.pruefeZusammenfassung({ ...z, phase: "Kunden-App in Musterstadt" }).fehler).toMatch(/unbekannter Wert/);
  expect(ZF.pruefeZusammenfassung({ ...z, region: { name: "kontakt@example.invalid", bestaetigt: true } }).ok).toBe(false);
  expect(ZF.pruefeZusammenfassung({ ...z, region: { name: "Musterstadt", bestaetigt: false } }).ok).toBe(false);
  expect(ZF.pruefeZusammenfassung({ ...z, zaehler: { ...z.zaehler, aufgabenOffen: 1.5 } }).ok).toBe(false);
  expect(ZF.pruefeZusammenfassung({ ...z, hash: "00000000" }).fehler).toMatch(/Prüfsumme/);
  // Server ab 1.6.1 verfügbar (Entscheidung des Gründers 14.12.2026); abgeschaltet (aktiv=false) weiterhin alles abgelehnt
  expect(ZF.ZF_AKTIV).toBe(true);
  const K = zfKv();
  expect((await ZF.zfFreigeben(K, "gruender", Date.now(), false)).ok).toBe(false);
  expect((await ZF.zfSpeichern(K, z, Date.now(), false)).ok).toBe(false);
  expect((await ZF.zfSpeichern(K, z)).fehler).toMatch(/keine Freigabe/); // verfügbar, aber ohne Freigabe nichts
  expect(K.m.has("zf:daten")).toBe(false);
  // mit künstlicher Aktivierung: ohne Freigabe nichts; mit Freigabe gespeichert und lesbar
  const t0 = Date.now();
  expect((await ZF.zfSpeichern(K, z, t0, true)).fehler).toMatch(/keine Freigabe/);
  expect((await ZF.zfFreigeben(K, "gruender", t0, true)).ok).toBe(true);
  expect((await ZF.zfSpeichern(K, { ...z, erstellt: t0 + 1000 }, t0 + 2000, true)).ok).toBe(true);
  expect((await ZF.zfLesen(K, t0 + 3000)).phase).toBe("vor_start");
  // veraltet nach 3 Tagen
  expect((await ZF.zfLesen(K, t0 + 4 * 864e5)).veraltet).toBe(true);
  expect(ZF.zfBefunde({ veraltet: true }, day(0))[0].art).toBe("zf_veraltet");
  // Widerruf: löscht sofort, erhöht die Epoche; alte Zusammenfassungen und alte Epochen werden nicht wieder angenommen
  const w = await ZF.zfWiderrufen(K, t0 + 5000);
  expect(w.geloescht).toBe(true);
  expect(w.epoche).toBe(1);
  expect(await ZF.zfLesen(K, t0 + 6000)).toBe(null);
  expect((await ZF.zfFreigeben(K, "gruender", t0 + 7000, true)).ok).toBe(true);
  expect((await ZF.zfSpeichern(K, { ...z, erstellt: t0 + 8000 }, t0 + 9000, true)).fehler).toMatch(/veraltete Freigabe/);
  expect((await ZF.zfSpeichern(K, { ...z, epoche: 1, erstellt: t0 + 4000 }, t0 + 9000, true)).fehler).toMatch(/Widerruf|Freigabe/);
  expect((await ZF.zfSpeichern(K, { ...z, epoche: 1, erstellt: t0 + 8000 }, t0 + 9000, true)).ok).toBe(true);
  // Status ohne Inhalte, mit vollständiger Feldliste
  const st = await ZF.zfStatus(K, t0 + 9500);
  expect(Object.keys(st.felder).length).toBe(15);
  expect(Object.keys(st.gespeichert).sort()).toEqual(["erstellt", "hash", "veraltet"]); // nur Metadaten, keine Inhalte
  expect(st).not.toHaveProperty("phase");
  expect(g.errors).toEqual([]);
});

test("Routing: allgemeine Beratungsfragen bleiben beim Sprachmodell, nur ausdrückliche Planfragen erzeugen den Nutzerplan", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(([a, b]) => [a, b, "Was würdest du tun, um mehr Mitglieder zu gewinnen?", "Was empfiehlst du, um mehr Mitglieder zu gewinnen?", "Erledige alles, um mehr Nutzer zu gewinnen."].map((q) => nutzerPlanFrage(q)), [T5, T5b]);
  expect(r).toEqual([true, true, false, false, false]);
  expect(g.errors).toEqual([]);
});

test("Antwortlänge: Worker-Stufen (vorbereitet) und Auswahl in der App", async ({ page }) => {
  expect(maxTokens()).toBe(MAX_TOKENS);
  expect(maxTokens("lang")).toBe(LAENGE.lang);
  expect(maxTokens("unsinn")).toBe(MAX_TOKENS);
  const m = [{ role: "user", content: "x".repeat(300) }];
  expect(estimateChat(m, [], undefined, 1200)).toBeGreaterThan(estimateChat(m, [], undefined, 400));
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(([t5]) => [kiLaenge("Danke!"), kiLaenge(t5), kiLaenge("Wie ist der Stand?", [], true), kiLaenge("Wie viele offene Aufgaben habe ich diese Woche eigentlich insgesamt?")], [T5]);
  expect(r).toEqual(["kurz", "lang", "kurz", "normal"]);
  expect(g.errors).toEqual([]);
});
