// Version 2.39.0: Fähigkeitenkatalog als gemeinsame Grundlage, handelnder Chat (Management-Lauf mit echten Aktionen,
// Prüfung am Datenstand, Rückgängig), strategische Maßnahmen (Veröffentlichungsreife, Meetup-Bündelung, Phase), Zielvorschlag,
// Rückblick ohne Beleg, Finanz-Hinweise, Lernerkenntnisse, abgeschnittene KI-Antworten, Darstellungsprüfung.
// Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const T1 = "Was sind aktuell die fünf wichtigsten Maßnahmen für Vivalink, warum sind sie wichtig und welche davon kannst du vollständig selbstständig erledigen?";
const T2 = "Analysiere den gesamten aktuellen Unternehmenszustand von Vivalink. Erkenne selbstständig Probleme, entwickle konkrete Lösungen und erledige alles, was du innerhalb deiner bestehenden Berechtigungen selbstständig erledigen kannst. Bereite die übrigen Maßnahmen möglichst vollständig für meine Freigabe vor.";
const T3 = "Welche Arbeiten kannst du für Vivalink vollständig selbstständig erledigen, auch wenn mein iPhone und iPad ausgeschaltet sind? Welche Arbeiten kannst du bisher nur vorbereiten und welche technischen Fähigkeiten fehlen dir noch?";

/* Künstliche Ausgangslage vor dem Start der Kunden-App (Musterstadt, leeres Markenprofil-Feld, unbelegter Rückblick …) */
async function szenario(page) {
  await page.evaluate(async (d) => {
    const mem = (id, cat, title, text) => ({ id, cat, title, text, status: "confirmed", active: true, private: false, date: d.m5, createdAt: 1, updatedAt: 1 });
    S.memory.push(mem("x1", "App", "Kunden-App Stand", "Die neue Kunden-App ist noch nicht veröffentlicht (Testangabe)."), mem("x2", "Strategie", "Startregion", "Vivalink startet zuerst in Musterstadt (Testangabe)."), mem("x3", "Ziele", "Operatives Ziel", ""));
    S.tasks = [
      { id: "a1", title: "Raum für den Spieleabend anfragen", prio: "hoch", area: "Meetup", due: d.p2, done: false, updatedAt: Date.now() },
      { id: "a2", title: "Spiele für das Meetup besorgen", prio: "mittel", area: "Meetup", due: d.p5, done: false, updatedAt: Date.now() },
      { id: "a3", title: "Meetup-Termin festlegen", prio: "hoch", area: "Meetup", due: "", done: false, updatedAt: Date.now() },
      { id: "a4", title: "Testtext Webseite", prio: "mittel", area: "Webseite", due: d.m3, done: false, updatedAt: Date.now() },
    ];
    S.meetup = { date: d.m10, place: "", goal: "" };
    S.studio.brand.region = "";
    S.studio.posts.push({ id: "p1", title: "Rückblick letztes Meetup", caption: "Was für ein Abend! Danke an alle.", auto: "rueckblick", kind: "post", status: "entwurf", date: d.p3, updatedAt: Date.now(), createdAt: Date.now() });
    await save();
    render();
  }, { m5: day(-5), m3: day(-3), m10: day(-10), p2: day(2), p3: day(3), p5: day(5) });
}

test("Fähigkeitenkatalog: nie großzügiger als die Richtlinie, Verbotenes bleibt verboten, Übertreibungen werden erkannt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(([T1, T3]) => {
    const lockerer = FAEHIG.filter((e) => e.policy && POLICY[e.policy] && FAEHIG_RANG[faehigKat(e)] < FAEHIG_RANG[POL_KAT(POLICY[e.policy].lvl, POLICY[e.policy].never)]).map((e) => e.id);
    const nie = Object.keys(POLICY).filter((k) => POLICY[k].never);
    const nieImKatalog = FAEHIG.filter((e) => nie.includes(e.policy)).map((e) => faehigKat(e));
    const unbekannt = faehigKat({ id: "x", kat: "selbst", policy: "gibt.es.nicht" });
    return {
      lockerer,
      nieImKatalog,
      unbekannt,
      ueber: faehigUebertreibung("Ich veröffentliche deine Instagram-Beiträge vollständig selbstständig. Das Wetter ist gut."),
      ehrlich: faehigUebertreibung("Instagram-Beiträge veröffentliche ich nie selbstständig, das machst nur du."),
      frage: [faehigFrage(T3), faehigFrage(T1), faehigFrage("Was kannst du alles automatisch erledigen?")],
    };
  }, [T1, T3]);
  expect(r.lockerer).toEqual([]);
  expect(r.nieImKatalog.length).toBeGreaterThan(3);
  expect(new Set(r.nieImKatalog)).toEqual(new Set(["verboten"]));
  expect(r.unbekannt).toBe("verboten");
  expect(r.ueber.length).toBe(1);
  expect(r.ehrlich).toEqual([]);
  expect(r.frage).toEqual([true, false, true]);
  expect(g.errors).toEqual([]);
});

test("Originalfrage 3 (Geräte aus): Antwort aus dem Katalog, vollständig, trennt Agent, Freigabe, Technik und Verbote", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (q) => {
    const a = await assistantAnswer({ topic: null }, q);
    return { eng: a.engine, t: a.blocks.map((b) => b.t).join("\n") };
  }, T3);
  expect(r.eng).toBe("katalog");
  expect(r.t).toMatch(/Bei ausgeschaltetem iPhone und iPad/);
  expect(r.t).toMatch(/Hintergrund-Agent/);
  expect(r.t).toMatch(/Ende-zu-Ende-Verschlüsselung/);
  expect(r.t).toMatch(/Vorbereitet – braucht deine Freigabe/);
  expect(r.t).toMatch(/NICHT selbstständig/);
  expect(r.t).toMatch(/Technisch noch nicht möglich/);
  expect(r.t).toMatch(/Bewusst ausgeschlossen \(keine fehlende Technik/);
  // Freigabepflichtiges steht nie unter „selbstständig“
  const selbst = r.t.split("Vorbereitet – braucht deine Freigabe")[0];
  expect(selbst).not.toMatch(/Instagram-Beitrag freigeben|Finanzeintrag erfassen/);
  // nicht mitten im Satz abgeschnitten
  expect(r.t.trim()).toMatch(/[.)“]$/);
  expect(g.errors).toEqual([]);
});

test("Originalfrage 1: genau fünf Maßnahmen, Veröffentlichungsreife vorn, Meetup-Aufgaben gebündelt, ehrliche Zuständigkeit", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  const r = await page.evaluate(async (q) => {
    const a = await assistantAnswer({ topic: null }, q);
    const M = kxMassnahmen(S, 5);
    const M8 = kxMassnahmen(S, 8).map((m) => m.titel);
    return { t: a.blocks.map((b) => b.t).join("\n"), M: M.map((m) => ({ titel: m.titel, wer: m.wer })), M8 };
  }, T1);
  expect(r.M.length).toBe(5);
  expect(r.t).not.toMatch(/Maßnahme(n)? ?[6-9]|\b[6-9]\. /);
  // strategisch vorn: nur eine kritische, überfällige Frist darf davor stehen; Marketing kommt danach
  const iR = r.M.findIndex((m) => /Veröffentlichungsreife der Kunden-App/.test(m.titel));
  expect(iR).toBeGreaterThanOrEqual(0);
  expect(iR).toBeLessThanOrEqual(1);
  expect(r.M.slice(0, iR).every((m) => /überfällig/.test(m.titel))).toBe(true);
  expect(r.M.filter((m) => /Testtext Webseite/.test(m.titel))).toEqual([]); // steckt schon in „überfällig“
  expect(r.t).toMatch(/Bestätigt: Startregion Musterstadt/);
  // Meetup-Aufgaben als eine Maßnahme; Ursache (unbelegtes Meetup) und Folge (Rückblick-Entwurf) zusammengefasst
  expect(r.M8.filter((m) => /gebündelt/.test(m)).length, JSON.stringify(r.M8)).toBe(1);
  expect(r.M8.filter((m) => /Raum für den Spieleabend|Spiele für das Meetup/.test(m))).toEqual([]);
  expect(r.M8.filter((m) => /Meetup vom .*Durchführung|liegt in der Vergangenheit|Rückblick-Entwurf ohne Beleg/.test(m)).length).toBe(1);
  // Datenlücken brauchen eine Angabe – nie „bereite ich vollständig vor“
  // (Ausnahme: der leere Zieleintrag hat einen vorbereiteten Vorschlag → Tipp genügt)
  for (const m of r.M) if (/fehlt Wissen|Veröffentlichungsreife|Durchführung/.test(m.titel)) expect(m.wer).toBe("fehlt");
  expect(r.M.find((m) => /ohne Inhalt/.test(m.titel)).wer).toBe("tipp");
  expect(r.M.some((m) => m.wer === "selbst")).toBe(false);
  // ab 2.40 (Auftrag §3): Antwort als Handlungsschwerpunkte – gleiche Aussage, neue Formulierung zugelassen
  expect(r.t).toMatch(/Keine der Maßnahmen kann ich vollständig ohne dich erledigen|Vollständig selbst:|Keinen der Schwerpunkte vollständig/);
  expect(g.errors).toEqual([]);
});

test("Originalfrage 2 (Arbeitsauftrag): Lauf ändert Daten nachweislich, protokolliert, prüft, berichtet in sechs Gruppen – nichts veröffentlicht", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  const r = await page.evaluate(async (q) => {
    const vorher = { tasks: S.tasks.length, posts: S.studio.posts.map((p) => p.id + ":" + p.status).join(","), log: ACTIONS.length };
    const a = await assistantAnswer({ topic: null }, q);
    const p = S.studio.posts.find((x) => x.id === "p1");
    return {
      eng: a.engine,
      t: a.blocks.map((b) => b.t).join("\n"),
      fertig: a.fertig,
      vorher,
      nachher: { tasks: S.tasks.length, posts: S.studio.posts.map((p) => p.id + ":" + p.status).join(",") },
      pruefen: p.pruefen,
      warn: factCheck(p),
      log: ACTIONS.slice(vorher.log).map((x) => x.name + ":" + x.ok),
    };
  }, T2);
  expect(r.eng).toBe("lauf");
  // tatsächliche Zustandsänderung + Protokoll + Prüfung am Datenstand
  expect(r.pruefen).toMatch(/Rückblick ohne Beleg/);
  expect(r.log).toContain("studio.check:true");
  expect(r.log).toContain("lauf.run:true");
  expect(r.t).toMatch(/Tatsächlich erledigt[\s\S]*geprüft: Markierung gespeichert/);
  expect(r.warn.join(" ")).toMatch(/Rückblick ohne Beleg/);
  // nichts veröffentlicht, nichts freigegeben, keine Aufgaben erzeugt
  expect(r.nachher.posts).toBe(r.vorher.posts);
  expect(r.nachher.tasks).toBe(r.vorher.tasks);
  // Gruppen des Berichts
  for (const h of ["Vorbereitet und freigabebereit", "Wartet auf Informationen von dir", "Technisch nicht möglich", "Nicht erforderlich"]) expect(r.t).toContain(h);
  expect(r.t).toMatch(/Region „Musterstadt“ im Markenprofil eintragen/);
  expect(r.t).toMatch(/„Operatives Ziel“: Vorschlag: Kunden-App veröffentlichen und in Musterstadt/);
  expect(r.t).toMatch(/Hat das Meetup am .* stattgefunden\?/);
  expect(r.t).not.toMatch(/Markenprofil für Instagram unvollständig – .*Region/); // nicht doppelt
  expect(r.fertig.map((x) => x.type)).toEqual(["lauf.undo", "lauf.batch"]);
  expect(g.errors).toEqual([]);
});

test("Lauf: Sammel-Übernahme mit einem Tipp, Ergebnis geprüft, Zielvorschlag nur als Einschätzung, alles rückgängig", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  const r = await page.evaluate(async () => {
    const R = await managementLauf({ by: "chat" });
    const A = laufAktionen(R);
    const batch = A.find((x) => x.type === "lauf.batch");
    const x = { id: uid(), lvl: lvlOf(batch), ...batch };
    const auto = await runAction(x, "auto"); // ohne deinen Tipp: abgelehnt
    const res = await runAction(x, "gruender");
    if (res && res.ok !== false) (x.status = "erledigt"), (x.undo = { imp: PREIMP && PREIMP.at });
    const ziel = S.memory.find((m) => m.id === "x3");
    const nach = { region: S.studio.brand.region, rb: S.studio.posts.find((p) => p.id === "p1").status, ziel: ziel.text, zst: ziel.status, a4: S.tasks.find((t) => t.id === "a4").due };
    await undoAction(x);
    const zurueck = { region: S.studio.brand.region, rb: S.studio.posts.find((p) => p.id === "p1").status, ziel: S.memory.find((m) => m.id === "x3").text, a4: S.tasks.find((t) => t.id === "a4").due };
    return { res, auto, nach, zurueck, lvl: x.lvl, batch };
  });
  expect(r.lvl).toBeGreaterThanOrEqual(2); // braucht deinen Tipp
  expect(r.auto.ok).toBe(false);
  expect(r.res.ok, JSON.stringify([r.res, r.batch])).not.toBe(false);
  expect(r.nach.region).toBe("Musterstadt");
  expect(r.nach.rb).toBe("abgelehnt"); // archiviert, nicht gelöscht
  expect(r.nach.ziel).toMatch(/^Vorschlag: /);
  expect(r.nach.zst).toBe("estimate"); // nie als bestätigt
  expect(r.nach.ziel).not.toMatch(/\d/); // keine erfundenen Zahlen oder Termine
  expect(r.nach.a4).not.toBe(day(-3));
  expect(r.zurueck).toEqual({ region: "", rb: "entwurf", ziel: "", a4: day(-3) });
  expect(g.errors).toEqual([]);
});

test("Lauf: Wiederholung ohne neue Daten führt nichts doppelt aus; Not-Aus verhindert jede Ausführung; Rückgängig der Markierung", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  const r = await page.evaluate(async () => {
    const R1 = await managementLauf({ by: "chat" });
    const n1 = ACTIONS.length;
    const R2 = await managementLauf({ by: "chat" });
    const wiederholt = { flag: R2.wiederholt, neu: ACTIONS.slice(n1).filter((a) => a.name !== "lauf.run").length, erledigt: R2.erledigt.length };
    // Rückgängig der Lauf-Arbeiten
    const u = laufAktionen(R1).find((x) => x.type === "lauf.undo");
    await undoAction({ ...u });
    const ohne = S.studio.posts.find((p) => p.id === "p1").pruefen;
    // Not-Aus
    await kvPut("lauf-last", null);
    AGENT.status = { einstellungen: { notaus: true } };
    const n3 = ACTIONS.length;
    const R3 = await managementLauf({ by: "chat" });
    return { wiederholt, ohne: ohne || null, notaus: R3.notaus, nachNotaus: S.studio.posts.find((p) => p.id === "p1").pruefen || null, neu3: ACTIONS.slice(n3).filter((a) => a.name !== "lauf.run").length, t3: laufBloecke(R3).map((b) => b.t).join("\n") };
  });
  expect(r.wiederholt.flag).toBe(true);
  expect(r.wiederholt.neu).toBe(0);
  expect(r.wiederholt.erledigt).toBe(0);
  expect(r.ohne).toBeNull();
  expect(r.notaus).toBe(true);
  expect(r.nachNotaus).toBeNull();
  expect(r.neu3).toBe(0);
  expect(r.t3).toMatch(/Not-Aus ist eingeschaltet/);
  expect(g.errors).toEqual([]);
});

test("Nach dem Start der Kunden-App: keine Veröffentlichungsreife-Maßnahme; Varianten des Arbeitsauftrags werden erkannt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    S.memory.push({ id: "y1", cat: "App", title: "Kunden-App Stand", text: "Die Kunden-App ist im App Store veröffentlicht (Testangabe).", status: "confirmed", active: true, private: false, date: today(), createdAt: 1, updatedAt: 1 });
    await save();
    return {
      phase: kxPhase().id,
      reif: kxMassnahmen(S, 8).some((m) => /Veröffentlichungsreife/.test(m.titel)),
      v: ["Erledige alles, was du kannst.", "Mach bitte alles, was du selbst erledigen darfst, und bereite den Rest vor", "Kümmere dich selbstständig um alles Erlaubte", "Was ist die Hauptstadt von Frankreich?", "Erledige nicht alles auf einmal, nur die Aufgabe X"].map(laufFrage),
    };
  });
  expect(r.phase).not.toBe("vor_start");
  expect(r.reif).toBe(false);
  expect(r.v).toEqual([true, true, true, false, false]);
  expect(g.errors).toEqual([]);
});

test("Abgeschnittene KI-Antwort: wird erkannt, einmal fortgesetzt oder deutlich als unvollständig gekennzeichnet", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    const lang = "Das ist ein ausführlicher Satz über die Lage. ".repeat(8);
    const cut = lang + "Außerdem kann ich bei ausgeschalteten Geräten den Hintergrund-Agenten";
    const ganz = lang + "Damit ist alles gesagt.";
    const keineZeit = await kiVollstaendig(cut, [], Date.now() + 1000);
    const orig = window.kiCall;
    window.kiCall = async () => ({ text: "nutzen, der die Webseite prüft. Mehr ist nicht möglich." });
    const fort = await kiVollstaendig(cut, [{ role: "user", content: "x" }], Date.now() + 20000);
    window.kiCall = orig;
    return { a: kiAbgeschnitten(cut), b: kiAbgeschnitten(ganz), c: kiAbgeschnitten("Kurz"), d: kiAbgeschnitten(lang + "\n1."), keineZeit, fort };
  });
  expect(r.a).toBe(true);
  expect(r.b).toBe(false);
  expect(r.c).toBe(false);
  expect(r.d).toBe(true);
  expect(r.keineZeit).toMatch(/Antwort unvollständig – Längengrenze/);
  expect(r.fort).toMatch(/Hintergrund-Agenten nutzen, der die Webseite prüft\. Mehr ist nicht möglich\.$/);
  expect(g.errors).toEqual([]);
});

test("Gedächtnis: Überschrift ohne Inhalt lässt sich nicht als bestätigt speichern (Ursache des leeren Eintrags)", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const vorher = await page.evaluate(() => S.memory.length);
  await page.click('nav button[data-id="memory"]');
  await page.click('[data-a="newMem"]');
  await page.fill("#f-title", "Operatives Ziel");
  await page.selectOption("#f-st", "confirmed");
  await page.click('#sheet [data-a="saveMem"]');
  await expect(page.locator("#toast")).toContainText("Inhalt fehlt");
  expect(await page.evaluate(() => S.memory.length)).toBe(vorher);
  await page.fill("#f-text", "Erstes Meetup mit App-Nutzern (Testangabe)");
  await page.click('#sheet [data-a="saveMem"]');
  await expect.poll(() => page.evaluate(() => S.memory.length)).toBe(vorher + 1);
  expect(g.errors).toEqual([]);
});

test("Finanzen: Zahlungsbestätigung gehört zur Rechnung (keine zweite Ausgabe), Frist = Eingangsdatum wird beanstandet", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (d) => {
    S.belege = [
      cleanBeleg({ id: "be-1", quelle: "email", ref: "r1", titel: "Rechnung 2026-77 Hosting", von: "anbieter.invalid", kategorie: "rechnung", datum: d.m5, frist: d.m5, zustand: "entwurf", erstellt: 1 }),
      cleanBeleg({ id: "be-2", quelle: "email", ref: "r2", titel: "Zahlungsbestätigung Hosting", von: "anbieter.invalid", kategorie: "rechnung", datum: d.m1, zustand: "entwurf", erstellt: 2 }),
    ];
    await save();
    const R = await managementLauf({ by: "chat" });
    return { h1: belegHinweise(S.belege[0]).map((h) => h.k), h2: belegHinweise(S.belege[1]), lauf: laufBloecke(R).map((b) => b.t).join("\n") };
  }, { m5: day(-5), m1: day(-1) });
  expect(r.h1).toContain("frist");
  const z = r.h2.find((h) => h.k === "zahlung");
  expect(z && z.id).toBe("be-1");
  expect(z.text).toMatch(/Nicht als zweite Ausgabe erfassen/);
  expect(r.lauf).toMatch(/unbekannt ≠ 0 €/);
  expect(r.lauf).toMatch(/Zahlungsbestätigung/);
  expect(g.errors).toEqual([]);
});

test("Lernen: Erkenntnisse nur aus echten Rückmeldungen; ohne Daten keine erfundenen Erfolge; kein Modelltraining", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    const leer = lernErkenntnisse();
    S.suggest = { "kx-signup": { mode: "nope", at: Date.now() }, "t-hn": { mode: "later", n: 3, until: "", at: Date.now() } };
    S.tasks.push({ id: "m1", title: "Plakat im Testcafé", done: true, deleted: false, measure: { outcome: "nicht-wirksam", checkAt: today() }, updatedAt: 1 });
    await save();
    return { leer, mit: lernErkenntnisse().map((e) => e.k), html: lernstandHtml() };
  });
  expect(r.leer).toEqual([]);
  expect(r.mit).toEqual(expect.arrayContaining(["unnoetig", "prioritaet", "annahme"]));
  expect(r.html).toMatch(/Kein Modelltraining/);
  expect(g.errors).toEqual([]);
});

test("Darstellung prüfen: misst Gerät, Zoom und Lage des Titels; Bericht ohne Inhalte; Autonomie zeigt Fähigkeiten", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    const D = darstellung();
    await diagSheet();
    const txt = document.querySelector("#diagTxt").value;
    const hat = !!document.querySelector("#darstellung");
    close();
    await autonomySheet();
    const fa = document.querySelector("#faehig") ? document.querySelector("#faehig").textContent : "";
    return { D, txt, hat, fa };
  });
  expect(r.hat).toBe(true);
  expect(r.D.titel).toMatch(/^x \d/);
  expect(r.D.seitenzoom).toBe(1);
  expect(r.D.ebenen).toEqual([]); // Titel ohne eigene Grafikebene
  expect(r.txt).toMatch(/Darstellung:\n- Gemessen: ja, Startseite/); // ab 2.40: Messung ausdrücklich ausgewiesen
  expect(r.fa).toMatch(/Vollständig selbstständig/);
  expect(r.fa).toMatch(/Bewusst ausgeschlossen/);
  expect(g.errors).toEqual([]);
});

test("Chat-Oberfläche: Arbeitsauftrag zeigt Bericht und „Alle übernehmen“ mit Rückgängig", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await szenario(page);
  await page.click('nav button[data-id="ai"]');
  await page.click('button[data-a="chatNew"]');
  await page.fill("#chatIn", "Erledige alles, was du selbst kannst, und bereite den Rest vor.");
  await page.click('[data-a="chatSend"]');
  await expect(page.locator("#app")).toContainText("Management-Lauf", { timeout: 15000 });
  await expect(page.locator("#app")).toContainText("Tatsächlich erledigt");
  await expect(page.locator("#app")).toContainText("Alle 5 vorbereiteten Lösungen übernehmen");
  expect(g.errors).toEqual([]);
});
