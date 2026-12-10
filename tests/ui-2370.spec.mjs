// Version 2.37.0: Problemlösung je Hinweis (Lösungsweg, vorbereitete Lösung mit einem Tipp, Rückgängig), Dringlichkeits-
// klassen, Gedächtnis-Intelligenz (Widersprüche, Ergänzung aus bestätigtem Wissen, Verknüpfung), Fehler nach Ursache
// gebündelt (vorübergehend schließt sich selbst), Agent-Eingang mit sechs Fragen, zusammengehörige Belege, Lernstand.
// Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, open, nav } from "./helpers.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");

test("Überfällige Aufgaben: Lösung vorbereitet (neue Fristen, max. 2 je Werktag), ein Tipp übernimmt, Rückgängig stellt her", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate(async (d) => {
    S.tasks = [
      { id: "a1", title: "Raum anfragen", prio: "hoch", area: "Meetup", due: d[0], done: false, updatedAt: Date.now() },
      { id: "a2", title: "Flyer gestalten", prio: "mittel", area: "Marketing", due: d[1], done: false, updatedAt: Date.now() },
      { id: "a3", title: "Getränke bestellen", prio: "niedrig", area: "Meetup", due: d[1], done: false, updatedAt: Date.now() },
      { id: "a4", title: "Musik auswählen", prio: "hoch", area: "Meetup", due: d[0], done: false, after: "a3", updatedAt: Date.now() },
    ];
    await save();
    render();
  }, [day(-3), day(-1)]);
  const plan = await page.evaluate(() => {
    const f = findings().find((x) => x.id === "t-od");
    const P = lsgPlan(f);
    return { t: P.vb && P.vb.t, label: P.vb && P.vb.label, entscheidung: P.entscheidung, klasse: f.klasse, ursache: P.ursache };
  });
  expect(plan.label).toBe("Neue Fristen übernehmen");
  expect(plan.t).toContain("4 überfällige Aufgaben");
  expect(plan.entscheidung).toContain("Rückgängig");
  expect(plan.klasse).toBe("dringend");
  expect(plan.ursache).toBeTruthy();
  // oben nur einmal überfällig: Tagesfortschritt ohne eigene Zeile, Kachel zählt
  await expect(page.locator("#dayProg")).not.toContainText("überfällig");
  await expect(page.locator(".stats6 .stat", { hasText: "überfällig" }).locator("b")).toHaveText("4");
  // die Lösung steht direkt unter „Heute zu tun“ (keine zusätzliche Empfehlung zum selben Thema)
  await expect(page.locator('.card.rec[data-fid="t-od"]')).toHaveCount(0);
  const row = page.locator('#today [data-a="lsgApply"][data-id="t-od"]');
  await expect(row).toContainText("Lösung vorbereitet: Neue Fristen übernehmen");
  await expect(row).toContainText("höchstens 2 je Werktag, Abhängigkeiten beachtet");
  await row.click();
  await expect(page.locator(".lsgu")).toContainText("Erledigt: 4 Änderungen");
  const r = await page.evaluate(() => {
    const t = today();
    const L = S.tasks.map((x) => x.due);
    const per = {};
    for (const d of L) per[d] = (per[d] || 0) + 1;
    return {
      alleZukunft: L.every((d) => d > t),
      maxJeTag: Math.max(...Object.values(per)),
      werktage: L.every((d) => ![0, 6].includes(new Date(d + "T12:00").getDay())),
      hochZuerst: S.tasks.find((x) => x.id === "a1").due <= S.tasks.find((x) => x.id === "a2").due,
      // „Musik auswählen“ wartet auf „Getränke bestellen“ → liegt trotz hoher Priorität danach
      abhaengig: S.tasks.find((x) => x.id === "a4").due > S.tasks.find((x) => x.id === "a3").due,
      weg: !findings().some((f) => f.id === "t-od"),
      log: ACTIONS.filter((a) => a.name === "plan.apply").map((a) => ({ by: a.by, ok: a.ok, lvl: a.lvl })),
      auto: mayRun("plan.apply", "auto").ok,
    };
  });
  expect(r).toEqual({ alleZukunft: true, maxJeTag: 2, werktage: true, hochZuerst: true, abhaengig: true, weg: true, log: [{ by: "gruender", ok: true, lvl: 2 }], auto: false });
  // Rückgängig (zweimal tippen wie bisher) stellt die alten Fristen wieder her
  await page.click('.lsgu button[data-a="undoImp"]');
  await page.click('.lsgu button[data-a="undoImp"]');
  await expect.poll(() => page.evaluate(() => S.tasks.find((x) => x.id === "a1").due)).toBe(day(-3));
  expect(g.errors).toEqual([]);
});

test("Hinweiskarte: vorbereitete Lösung als Hauptaktion, Lösungsweg eingeklappt, „Als Aufgabe anlegen“ entfällt", async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    S.tasks = [
      { id: "h1", title: "Wichtige Aufgabe ohne Frist", prio: "hoch", area: "App", due: "", done: false, updatedAt: Date.now() },
      { id: "h2", title: "Zweite wichtige Aufgabe", prio: "hoch", area: "App", due: "", done: false, updatedAt: Date.now() },
    ];
    await save();
    showAll = true;
    render();
  });
  const card = page.locator('.card.rec[data-fid="t-hn"]');
  await expect(card.locator(".lsg")).toContainText("Lösung vorbereitet: Fristen für 2 wichtige Aufgaben");
  await expect(card.locator('.recmain button[data-a="lsgApply"]')).toHaveText("Fristen übernehmen");
  await expect(card.locator('button[data-a="mk"]')).toHaveCount(0);
  await expect(card.locator("details summary")).toHaveText("Lösungsweg und Details");
  await expect(card.locator("details")).toContainText("Entscheidung nötig:");
  await card.locator('button[data-a="lsgApply"]').click();
  await expect.poll(() => page.evaluate(() => S.tasks.every((x) => x.due > today()))).toBe(true);
});

test("Dringlichkeitsklassen: Instagram-Entwürfe erst kurz vor dem Termin dringend; Voraussetzung und Verbesserungen langfristig", async ({ page }) => {
  await open(page);
  const r = await page.evaluate((d) => {
    S.tasks = [];
    const mk = (date, title) => S.studio.posts.push(makePost({ date, pillar: "tipps", type: "einzelbild", title, slides: [{ template: "cover", title: "", text: "" }], caption: "" }, "test"));
    S.studio.posts = [];
    mk(d[5], "Tipp A");
    mk(d[6], "Tipp B");
    mk(d[6], "Tipp C");
    FIND_MEMO = null;
    const spaet = findings().find((f) => f.id === "ig-wait");
    mk(d[1], "Tipp D");
    const bald = findings().find((f) => f.id === "ig-wait");
    // Kennzahl mit bestätigtem Wert 0 unter dem Ziel: Datenlage benannt
    const m = S.metrics.find((x) => x.dir === "up");
    m.goal = 10;
    addVal(m.id, { date: today(), value: 0, status: "confirmed", src: "manual" });
    const go = findings().find((f) => f.id === "m-go-" + m.key);
    return {
      spaet: { sev: spaet.sev, klasse: spaet.klasse, action: spaet.action },
      bald: { sev: bald.sev, klasse: bald.klasse, action: bald.action },
      null0: go && go.why.join(" "),
      lang: lsgKlasse({ id: "m-nv", sev: 1 }),
      wait: lsgKlasse({ id: "mt-pace", sev: 3, wait: "Ort fehlt" }),
    };
  }, Object.fromEntries([1, 5, 6].map((n) => [n, day(n)])));
  expect(r.spaet).toMatchObject({ sev: 1, klasse: "normal" });
  expect(r.spaet.action).toContain("Freigabe bis");
  expect(r.bald).toMatchObject({ sev: 2, klasse: "dringend" });
  expect(r.bald.action).toContain("morgen");
  expect(r.null0).toContain("Bestätigter Wert 0");
  expect(r.lang).toBe("langfristig");
  expect(r.wait).toBe("langfristig");
});

test("Gedächtnis: Widerspruch erkannt und mit einem Tipp aufgelöst, Ergänzung nur aus bestätigtem, nicht vertraulichem Wissen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate(async (d) => {
    S.tasks = [];
    S.memory = [
      { id: "p1", ...{ cat: "Meetup", title: "Teilnahmebeitrag Meetup", text: "Der Beitrag beträgt 10 Euro pro Person.", date: d.alt } },
      { id: "p2", ...{ cat: "Meetup", title: "Teilnahmebeitrag Meetup", text: "Der Beitrag beträgt 15 Euro pro Person.", date: d.neu } },
      { id: "d1", cat: "Meetup", title: "Treffpunkt Meetup", text: "Treffpunkt ist das Café am Markt.", date: d.neu },
      { id: "d2", cat: "Meetup", title: "Treffpunkt Meetup", text: "Treffpunkt ist das Café am Markt.", date: d.alt },
      { id: "e1", cat: "Marketing", title: "Zielgruppe Instagram", text: "", status: "estimate", date: d.neu },
      { id: "s1", cat: "Marketing", title: "Zielgruppe für Instagram und Webseite", text: "Neu Zugezogene zwischen 25 und 40 Jahren.", date: d.alt },
      { id: "e2", cat: "Ziele", art: "ziel", title: "Jahresziel Mitglieder", text: "", status: "estimate", date: d.neu },
      { id: "v1", cat: "Ziele", title: "Jahresziel Mitglieder intern", text: "Vertraulich: interne Zahl.", private: true, date: d.alt },
    ].map((o) => ({ status: "confirmed", reason: "", result: "", private: false, active: true, createdAt: Date.now(), updatedAt: Date.now(), ...o }));
    await save();
    render();
  }, { alt: day(-40), neu: day(-2) });
  const r = await page.evaluate(() => {
    const F = findings();
    const wid = F.find((f) => f.id === "g-wid"),
      leer = F.find((f) => f.id === "g-leer");
    const vbL = lsgVorbereitet(leer);
    return { wid: wid && { title: wid.title, sev: wid.sev, why: wid.why }, leer: leer && leer.title, vbL: vbL && vbL.t, paare: memWidersprueche().length, e2: memErgaenzung(S.memory.find((m) => m.id === "e2")), e1: memErgaenzung(S.memory.find((m) => m.id === "e1")) };
  });
  expect(r.paare).toBe(1); // gleicher Inhalt (Treffpunkt) ist Dublette, kein Widerspruch
  expect(r.wid.title).toBe("1 möglicher Widerspruch im Gedächtnis");
  expect(r.wid.sev).toBe(2);
  expect(r.leer).toBe("2 Gedächtniseinträge ohne Inhalt");
  expect(r.e1.quelle).toBe("Zielgruppe für Instagram und Webseite");
  expect(r.e2.fehlt).toContain("Zielwert"); // vertrauliches Wissen wird nie als Quelle verwendet
  expect(r.e2.text).toBeUndefined();
  expect(r.vbL).toContain("es fehlt: Zielwert");
  // Gedächtnis-Ansicht: Widerspruch und Verwandtes an der Karte
  await nav(page, "memory");
  await expect(page.locator('[data-mid="p2"] .mem-wid')).toContainText("Möglicher Widerspruch zu „Teilnahmebeitrag Meetup“");
  await expect(page.locator('[data-mid="d1"] .mem-rel')).toContainText("Verwandt:");
  await expect(page.locator("#memCare")).toContainText("1 möglicher Widerspruch");
  // auflösen: neuere Angabe gilt, ältere bleibt als ersetzt im Verlauf
  await nav(page, "home");
  const res = await page.evaluate(async () => {
    const a = await lsgApply("g-wid");
    const p1 = S.memory.find((m) => m.id === "p1"),
      p2 = S.memory.find((m) => m.id === "p2");
    const b = await lsgApply("g-leer");
    const e1 = S.memory.find((m) => m.id === "e1"),
      e2 = S.memory.find((m) => m.id === "e2");
    return { a: a.ok && a.weg, p1: [p1.active, p1.supersededBy], p2: p2.supersedes, b: b.n, e1: [e1.text, e1.status], e2: e2.text };
  });
  expect(res.a).toBe(true);
  expect(res.p1).toEqual([false, "p2"]);
  expect(res.p2).toBe("p1");
  expect(res.b).toBe(1);
  expect(res.e1).toEqual(["Neu Zugezogene zwischen 25 und 40 Jahren.", "estimate"]);
  expect(res.e2).toBe("");
  expect(g.errors).toEqual([]);
});

test("Selbstreparatur: Fehler nach Ursache gebündelt; ohne Beleg nur „nicht erneut beobachtet“", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const now = Date.now();
    LOG.length = 0;
    LOG.push({ at: now - 3 * 864e5, level: "error", code: "sync.merge", msg: "alt" });
    for (let i = 0; i < 3; i++) LOG.push({ at: now - i * 6e4, level: "error", code: i ? "js.error" : "js.promise", msg: "Testfehler " + i });
    FIND_MEMO = null;
    const f = findings().find((x) => x.id === "sys-err");
    const B = fehlerBuendel(now);
    // 2.38: alles älter als 24 Std. gilt NICHT als „durch Zeit behoben“, sondern als „nicht erneut beobachtet“ (Hinweis bleibt, schwächer)
    for (const e of LOG) e.at = now - 2 * 864e5;
    FIND_MEMO = null;
    const g2 = findings().find((x) => x.id === "sys-err");
    // ein Beleg (erfolgreiche Synchronisierung danach) macht daraus „wahrscheinlich behoben“
    const B2 = fehlerBuendel(now);
    const syncAlt = SYNC_STATE;
    SYNC_STATE = { ...(syncAlt || {}), last: now };
    const B3 = fehlerBuendel(now);
    SYNC_STATE = syncAlt;
    return {
      title: f.title, sev: f.sev, why: f.why, n: B.length, vorbei: B.filter((b) => b.vorbei).length,
      spaet: g2 && { title: g2.title, sev: g2.sev },
      zustaende: B2.map((b) => b.zustand).sort(),
      mitBeleg: B3.map((b) => b.zustand).sort(),
    };
  });
  expect(r.title).toBe("3 technische Fehler in den letzten 7 Tagen (1 Ursache)");
  expect(r.sev).toBe(2);
  expect(r.why.join(" ")).toContain("js.promise, js.error");
  expect(r.why.join(" ")).toContain("nicht erneut beobachtet seit");
  expect(r.why.join(" ")).not.toContain("von selbst erledigt");
  expect(r).toMatchObject({ n: 2, vorbei: 1 });
  expect(r.spaet).toEqual({ title: "2 technische Störungen nicht erneut beobachtet – Behebung nicht belegt", sev: 1 });
  expect(r.zustaende).toEqual(["beobachtet", "beobachtet"]);
  expect(r.mitBeleg).toEqual(["beobachtet", "wahrscheinlich"]);
});

test("Agent-Eingang: sechs Fragen je Vorgang, Webseiten-Sicherheit vorbereitet vs. Information fehlt, Belege nur gruppiert", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const paint = (anbieter) =>
    page.evaluate((anbieter) => {
      window.VL_AGENT_URL = "http://127.0.0.1:9/agent"; // nie aufgerufen: Ansicht wird direkt gezeichnet
      const now = Date.now();
      AGENT.status = {
        einstellungen: { notaus: false, levels: { technik: 2 } },
        bereiche: { technik: { name: "Technik", max: 4 }, email: { name: "E-Mail", max: 2 } },
        stufen: ["Aus", "Beobachten", "Vorbereiten", "Ausführen nach Freigabe", "Selbstständig"],
        stufenGrenze: 3,
        letzterLauf: now - 5 * 6e4,
        gesundheit: { ok: true, checks: [] },
        kontingent: { req: 40, writes: 12, runs: 30, exec: 1, grenzen: { anfragen: 2000, schreiben: 500, kostenlos: 100000 } },
        aktionen: { hinweis: { area: null, klasse: "vorbereiten", titel: "Hinweis" } },
        ueberwachung: { ziele: [{ key: "w", name: "Testseite", ok: true, anbieter }] },
      };
      AGENT.items = [
        { id: "w1", status: "offen", sev: 1, titel: "Sicherheit der Webseite verbessern: Testseite (3)", detail: "Kein Rahmenschutz; keine Referrer-Policy; keine CSP\nGemeinsame Ursache: Die Webseite sendet keine Sicherheits-Kopfzeilen. Vorbereitete Lösung (Cloudflare, statische Webseite): Datei „_headers“ …", created: now, area: "technik", action: { type: "hinweis" } },
        { id: "b1", status: "offen", sev: 1, titel: "Rechnung: „Rechnung 1001“", detail: "E-Mail von beispiel-hosting.invalid. Inhalt nur in Gmail bzw. auf dem Gerät öffnen.", created: now - 864e5, area: "email", extern: true, quelle: "email" },
        { id: "b2", status: "offen", sev: 1, titel: "Mahnung: „Zahlungserinnerung 1001“", detail: "E-Mail von beispiel-hosting.invalid. Inhalt nur in Gmail bzw. auf dem Gerät öffnen.", created: now, area: "email", extern: true, quelle: "email" },
        { id: "b3", status: "offen", sev: 1, titel: "Rechnung: „Andere Firma“", detail: "E-Mail von andere-firma.invalid. Inhalt nur in Gmail.", created: now, area: "email", extern: true, quelle: "email" },
      ];
      AGENT.recent = [];
      AGENT.at = now;
      agentPaint("", false);
    }, anbieter);
  await paint("Cloudflare");
  const w = page.locator('[data-ag="w1"]');
  await expect(w.locator(".agw")).toContainText("Warum wichtig:");
  await expect(w.locator(".agw")).toContainText("Schon erledigt:");
  await expect(w.locator(".agw-ok")).toContainText("Datei „_headers“"); // 2.38: mit Hinweis, dass sie nur für Cloudflare Pages/Worker gilt
  await expect(w.locator(".agw-ok")).toContainText("nur für Cloudflare Pages");
  await expect(w.locator(".agn")).toContainText("_headers");
  await expect(page.locator("#sheet")).not.toContainText("(bereitet vor)");
  // je Beleg eine eigene Karte; gleicher Absender wird nur als möglicherweise zusammengehörig benannt
  await expect(page.locator('[data-ag="b1"]')).toHaveCount(1);
  await expect(page.locator('[data-ag="b2"]')).toHaveCount(1);
  await expect(page.locator('[data-ag="b1"] .agw-nb')).toContainText("Zahlungserinnerung 1001");
  await expect(page.locator('[data-ag="b1"] .agw-nb')).toContainText("nichts zusammengelegt oder gebucht");
  await expect(page.locator('[data-ag="b3"] .agw-nb')).toHaveCount(0);
  await expect(page.locator('[data-ag="b1"] .agw-f')).toContainText("Betrag, Datum und Status");
  // anderer Anbieter: „_headers“ nicht übertragbar; 2.38: anbieterspezifisch vorbereitet (HSTS-Schalter), Rest als fehlend benannt
  await paint("Squarespace");
  await expect(page.locator('[data-ag="w1"] .agw-ok')).toContainText("HSTS Secure");
  await expect(page.locator('[data-ag="w1"] .agw-ok')).not.toContainText("Datei „_headers“");
  await expect(page.locator('[data-ag="w1"] .agw-f')).toContainText("wirkt dort nicht");
  expect(g.errors).toEqual([]);
});

test("Lernstand: belegte Zählungen, bei zu wenig Daten keine Aussage zur Wirksamkeit", async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    S.suggest = { "t-wk": { until: addDays(today(), 7), mode: "later", at: Date.now(), sev: 1, n: 1 }, "g-gap": { until: addDays(today(), 180), mode: "nope", at: Date.now(), sev: 1, n: 1 } };
    S.tasks = [{ id: "m1", title: "Maßnahme", prio: "mittel", area: "Ziele", due: "", done: true, doneAt: Date.now(), fid: "x", src: "massnahme", measure: { finding: "x", metric: null, start: today(), checkAt: today(), outcome: "wirksam" }, updatedAt: Date.now() }];
    await save();
    render();
  });
  await nav(page, "more");
  await page.click('button[data-a="lern"]');
  const c = page.locator("#lernstand");
  await expect(c).toContainText("Zurückgestellt („Später“)");
  await expect(c.locator(".lsz", { hasText: /^\s*Zurückgestellt/ }).locator("b")).toHaveText("1");
  await expect(c.locator(".lsz", { hasText: "Nicht relevant" }).locator("b")).toHaveText("1");
  await expect(c.locator(".lsz", { hasText: "Hinweise als Aufgabe erledigt" }).locator("b")).toHaveText("1"); // 2.38: Ausführung/Ergebnis/Wirksamkeit getrennt
  await expect(c).toContainText("Zu wenig Daten für eine Aussage zur Wirksamkeit (1 ausgewertete Maßnahme");
});
