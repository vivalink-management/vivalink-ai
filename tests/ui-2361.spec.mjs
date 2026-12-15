// Version 2.36.1: kompaktere Startseite (2×2-Kennzahlen, Entwicklungen und Ziele unter „Alle Kennzahlen“, kurzer
// Wochenbericht), seitenweise Aufgabenliste, verständliche Einzahl/Mehrzahl, klügere Empfehlungen (gleiche Absicht,
// Voraussetzungen, Art, kürzlich erledigt, KI-Vorschläge ohne Doppeltes), Agent-Karten mit nächstem Schritt und eine
// mitlaufende „Schließen“-Leiste in langen Fenstern. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, open, nav } from "./helpers.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");

test("Startseite: vier zentrale Kennzahlen im 2×2-Raster, Umsatz mit Quelle, historische Registrierungen getrennt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate((d) => {
    const id = (k) => S.metrics.find((m) => m.key === k).id;
    addVal(id("reg_total"), { date: d, value: 12, status: "confirmed", src: "manual" });
    addVal(id("reg_hist"), { date: d, value: 900, status: "confirmed", src: "manual" });
    addVal(id("active_users"), { date: d, value: 5, status: "confirmed", src: "manual" });
    addVal(id("payments"), { date: d, value: 240, status: "confirmed", src: "manual" });
    addVal(id("inc"), { date: d, value: 999, status: "confirmed", src: "manual" });
    return save().then(render);
  }, day(0));
  const tiles = page.locator("#kpis .kpi");
  await expect(tiles).toHaveCount(4);
  await expect(tiles.nth(0)).toContainText("Registrierungen");
  await expect(tiles.nth(0)).toContainText("12");
  await expect(page.locator("#kpis")).not.toContainText("900"); // frühere Formular-Registrierungen nie mitgezählt
  await expect(tiles.nth(1)).toContainText("Aktive Nutzer");
  await expect(tiles.nth(2)).toContainText("Meetup-Anmeldungen");
  await expect(tiles.nth(2)).toContainText("noch kein Wert");
  await expect(tiles.nth(3)).toContainText("Umsatz");
  await expect(tiles.nth(3)).toContainText("240 €");
  await expect(tiles.nth(3)).toContainText("Zahlungen"); // Quelle steht dabei
  // zwei Spalten: 1 und 2 in einer Zeile, 3 darunter
  const box = await tiles.evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.top), Math.round(r.left)]));
  expect(box[0][0]).toBe(box[1][0]);
  expect(box[2][0]).toBeGreaterThan(box[0][0]);
  expect(box[2][1]).toBe(box[0][1]);
  // Tippen öffnet die Kennzahl
  await tiles.nth(0).click();
  await expect(page.locator("#sheet h1")).toContainText("Gesamtzahl der Registrierungen");
  await page.click('#sheet button[data-a="close"]');
  // ohne Zahlungen: Einnahmen als Umsatz
  await page.evaluate(() => {
    const m = S.metrics.find((x) => x.key === "payments");
    m.entries.forEach((e) => (e.deleted = true));
    render();
  });
  await expect(tiles.nth(3)).toContainText("999 €");
  await expect(tiles.nth(3)).toContainText("Einnahmen");
  // „Alle Kennzahlen“: Liste aller Kennzahlen, dann wieder zuklappen
  await page.click('button[data-a="allMet"]');
  await expect(page.locator('#app .card[data-a="met"]')).toHaveCount(await page.evaluate(() => S.metrics.length));
  await page.click('button[data-a="allMet"]');
  await expect(page.locator('#app .card[data-a="met"]')).toHaveCount(0);
  expect(g.errors).toEqual([]);
});

test("Wochenbericht auf der Startseite: höchstens drei Zeilen, ganzer Bericht einen Tipp entfernt", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    WR_NEW = "2026-W50";
    render();
  });
  await expect(page.locator("#wrNew")).toContainText("Dein Wochenbericht");
  expect(await page.locator("#wrNew .wrl").count()).toBeLessThanOrEqual(3);
  await expect(page.locator("#wrNew")).not.toContainText("ERLEDIGT");
  await page.click('#wrNew button[data-a="report"]');
  await expect(page.locator("#wr")).toHaveValue(/ERLEDIGT/);
});

test("Aufgaben: lange Listen seitenweise (40 je Schritt), kein Symbol je Karte, Erledigt-Knopf bleibt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate(() => {
    for (let i = 0; i < 95; i++) S.tasks.push({ id: "p" + i, title: "Seitenaufgabe " + i, prio: "mittel", area: "App", due: "", done: false, createdAt: Date.now(), updatedAt: Date.now() });
    return save();
  });
  await nav(page, "tasks");
  const open_ = await page.evaluate(() => liveTasks().filter((x) => !x.done).length);
  await expect(page.locator(".tcard")).toHaveCount(40);
  await expect(page.locator(".tcard .tdone svg")).toHaveCount(0);
  await expect(page.locator(".tcard .tdone").first()).toHaveText("✓ Erledigt");
  const more = page.locator('button[data-a="taskMore"]');
  await expect(more).toContainText(`Weitere 40 von ${open_ - 40} Aufgaben anzeigen`);
  await more.click();
  await expect(page.locator(".tcard")).toHaveCount(80);
  await more.click();
  await expect(page.locator(".tcard")).toHaveCount(open_);
  await expect(more).toHaveCount(0);
  // Erledigen funktioniert weiter
  await page.locator(".tcard .tdone").first().click();
  expect(await page.evaluate(() => liveTasks().filter((x) => !x.done).length)).toBe(open_ - 1);
  expect(g.errors).toEqual([]);
});

test("Sprache: Einzahl und Mehrzahl statt „(e)“ – Datenkonflikte, Instagram, Aufgaben", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    S.conflicts = [{ id: "c1", kind: "record", list: "tasks", title: "A", at: Date.now(), mine: { id: "x", updatedAt: 2 }, other: { id: "x", updatedAt: 1 } }];
    const eins = todayList().find((x) => x.a === "konflikte").title;
    S.conflicts.push({ id: "c2", kind: "record", list: "tasks", title: "B", at: Date.now(), mine: { id: "y", updatedAt: 2 }, other: { id: "y", updatedAt: 1 } });
    const zwei = todayList().find((x) => x.a === "konflikte").title;
    return { eins, zwei, p: [pl(1, "Aufgabe", "Aufgaben"), pl(3, "Aufgabe", "Aufgaben"), pl(0, "Aufgabe", "Aufgaben")] };
  });
  expect(r.eins).toBe("1 Datenkonflikt lösen");
  expect(r.zwei).toBe("2 Datenkonflikte lösen");
  expect(r.p).toEqual(["1 Aufgabe", "3 Aufgaben", "0 Aufgaben"]);
  // kein „(e)“, „(n)“ oder „Beitrag/Beiträge“ mehr in der sichtbaren Startseite und in den Hinweisen
  const txt = await page.evaluate(() => (render(), document.querySelector("#app").textContent + findings().map((f) => f.title + f.action).join(" ")));
  expect(txt).not.toMatch(/\((e|n|en|r|s)\)|Beitrag\/Beiträge/);
});

test("Empfehlungen: gleiche Absicht trotz anderer Worte, Voraussetzungen, Art, kürzlich erledigt", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const same = [
      sameIntent("Einladungsrunde für das nächste Meetup starten", "Mitglieder zum kommenden Treffen einladen"),
      sameIntent("Instagram-Beitrag zum Meetup veröffentlichen", "Finanzen für Dezember prüfen"),
      sameIntent("Erinnerung an Anmeldungen verschicken", "An die Anmeldung erinnern"),
    ];
    // Meetup ohne Ort in 10 Tagen, Ziel 20, Anmeldungen 2 → „mt-pace“ (Einladungsrunde) wartet auf den Ort
    S.meetup = { date: addDays(today(), 10), place: "", goal: "20", note: "" };
    const su = S.metrics.find((m) => m.key === "signups");
    addVal(su.id, { date: today(), value: 2, status: "confirmed", src: "manual" });
    const F = findings();
    const pace = F.find((f) => f.id === "mt-pace"),
      ms = F.find((f) => f.id === "mt-ms");
    const top = pickTop(F).map((f) => f.id);
    // Kunden-App laut bestätigtem Gedächtnis noch nicht veröffentlicht
    S.memory.push({ id: "ka", cat: "Geschäftsmodell", title: "Kunden-App", text: "Die Kunden-App ist noch nicht veröffentlicht (App-Store-Prüfung läuft).", status: "confirmed", date: today(), active: true, createdAt: Date.now(), updatedAt: Date.now() });
    const app = kundenAppLive();
    return { same, pace: pace && { wait: pace.wait, art: pace.art }, ms: ms && { art: ms.art, unlocks: ms.unlocks }, top, app };
  });
  expect(r.same).toEqual([true, false, true]);
  expect(r.pace.wait).toContain("Ort");
  expect(r.pace.art).toBe("annahme");
  expect(r.ms.art).toBe("info");
  expect(r.ms.unlocks).toBe(true);
  expect(r.top).not.toContain("mt-pace");
  expect(r.top).toContain("mt-ms");
  expect(r.app).toBe(false);
  // Anzeige: zurückgestellt unter „Alle Hinweise“, Art im Kennzeichen
  await page.evaluate(() => render());
  await page.click('button[data-a="all"]');
  await expect(page.locator(".card.rec", { hasText: "Anmeldungen hinter dem Richtwert" })).toContainText("Zurückgestellt: Erst den Ort des Meetups festlegen");
  await expect(page.locator(".card.rec", { hasText: "Angaben fehlen" }).locator(".chip").first()).toHaveText("Fehlende Info · Fakt");
  // kürzlich als Aufgabe erledigt → erscheint 7 Tage nicht erneut (außer bei hoher Dringlichkeit)
  const r2 = await page.evaluate(() => {
    S.meetup.place = "Testort";
    const f = findings().find((x) => x.sev < 3);
    S.tasks.push({ id: "fx", title: f.title, fid: f.id, prio: "mittel", area: "Ziele", due: "", done: true, doneAt: Date.now() - 864e5, createdAt: Date.now(), updatedAt: Date.now() });
    const weg = !findings().some((x) => x.id === f.id);
    S.tasks.find((x) => x.id === "fx").doneAt = Date.now() - 8 * 864e5;
    const wieder = findings().some((x) => x.id === f.id);
    return { weg, wieder };
  });
  expect(r2).toEqual({ weg: true, wieder: true });
});

test("KI-Vorschläge aus mehreren Wochenanalysen: Doppeltes einmal, vorhandene Aufgaben markiert", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    S.tasks.push({ id: "vt", title: "Sponsoren für das Frühjahr ansprechen", prio: "mittel", area: "Ziele", due: "", done: false, createdAt: Date.now(), updatedAt: Date.now() });
    const it = (n, title) => ({ n, title, prio: "mittel", area: "Ziele", due: "", why: "", after: null, decision: false, dup: null });
    PROPOSALS = [
      { id: "w2", at: Date.now(), items: [it(1, "Einladungsrunde für das nächste Meetup starten"), it(2, "Sponsoren für das Frühjahr ansprechen")] },
      { id: "w1", at: Date.now() - 7 * 864e5, items: [it(1, "Mitglieder zum kommenden Treffen einladen"), it(2, "Instagram-Reel zur Location planen")] },
    ];
    const D = proposalsDeduped();
    const L = decisionsList().filter((x) => x.a === "propOpen").map((x) => x.title);
    const M = proposalsMerged();
    return { D: D.map((p) => [p.id, p.items.map((i) => [i.title, !!i.dup])]), L, M: M.items.map((i) => [i.title, i.mal, !!i.neu, !!i.veraltet, !!i.dup]), aktiv: M.aktiv.map((i) => i.title), zug: M.zugeordnet.map((i) => i.title), arch: M.archiviert.map((i) => i.title), ids: M.ids, stored: PROPOSALS[1].items.length };
  });
  expect(r.D).toEqual([
    ["w2", [["Einladungsrunde für das nächste Meetup starten", false], ["Sponsoren für das Frühjahr ansprechen", true]]],
    ["w1", [["Instagram-Reel zur Location planen", false]]],
  ]);
  // ab 2.43: alle Wochenanalysen in EINER Karte zusammengeführt (neu / wiederholt / nicht mehr vorgeschlagen)
  // ab 2.45: nur Neues zur Auswahl; Vorhandenes zugeordnet, nicht mehr Vorgeschlagenes archiviert (gespeichert bleibt alles)
  expect(r.L).toEqual(["KI-Vorschläge prüfen: 1 Aufgabe"]);
  expect(r.aktiv).toEqual(["Einladungsrunde für das nächste Meetup starten"]);
  expect(r.zug).toEqual(["Sponsoren für das Frühjahr ansprechen"]);
  expect(r.arch).toEqual(["Instagram-Reel zur Location planen"]);
  expect(r.M).toEqual([
    ["Einladungsrunde für das nächste Meetup starten", 2, false, false, false],
    ["Sponsoren für das Frühjahr ansprechen", 1, true, false, true],
    ["Instagram-Reel zur Location planen", 1, false, true, false],
  ]);
  expect(r.ids).toEqual(["w2", "w1"]);
  expect(r.stored).toBe(2); // Gespeichertes bleibt unverändert
});

test("Agent-Karten: jeder Vorgang mit klarem nächsten Schritt, Störung von Hinweis unterschieden; lange Fenster mit mitlaufendem Schließen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate(() => {
    window.VL_AGENT_URL = "http://127.0.0.1:9/agent"; // nie aufgerufen: Ansicht wird direkt gezeichnet
    const now = Date.now();
    AGENT.status = {
      einstellungen: { notaus: false, levels: { technik: 2 } },
      bereiche: { technik: { name: "Technik", max: 4 } },
      stufen: ["Aus", "Beobachten", "Vorbereiten", "Ausführen nach Freigabe", "Selbstständig"],
      stufenGrenze: 3,
      letzterLauf: now - 5 * 6e4,
      gesundheit: { ok: true, checks: [] },
      kontingent: { req: 40, writes: 12, runs: 30, exec: 1, grenzen: { anfragen: 2000, schreiben: 500, kostenlos: 100000 } },
      aktionen: {},
    };
    AGENT.items = [
      { id: "k1", status: "offen", sev: 3, titel: "Datenbank nicht erreichbar", detail: "Fehler 503 seit 10 Minuten\nweitere technische Angaben", created: now, area: "technik" },
      { id: "h1", status: "offen", sev: 1, titel: "Hinweis", detail: "kurz", created: now, area: "technik" },
      { id: "v1", status: "offen", sev: 1, titel: "Verbesserungsvorschlag", detail: "Vorschlag: Bilder verkleinern", created: now, area: "technik" },
      ...Array.from({ length: 12 }, (_, i) => ({ id: "n" + i, status: "offen", sev: 1, titel: "Hinweis " + i, detail: "Text " + i, created: now - i, area: "technik" })),
    ];
    AGENT.recent = [];
    AGENT.at = now;
    agentPaint("", false);
  });
  for (const id of ["k1", "h1", "v1"]) await expect(page.locator(`[data-ag="${id}"] .agn`)).toHaveCount(1);
  await expect(page.locator('[data-ag="k1"] .agk')).toHaveText("Störung");
  await expect(page.locator('[data-ag="k1"] .agn')).toContainText("Ursache");
  await expect(page.locator('[data-ag="h1"] .agk')).toHaveText("Hinweis");
  await expect(page.locator('[data-ag="h1"]')).not.toContainText("normal ·"); // normale Priorität nicht eigens genannt
  await expect(page.locator("#agNotausBtn")).toBeVisible(); // Not-Aus unverändert sichtbar
  // mitlaufende Schließen-Leiste: auch ganz unten sichtbar und wirksam
  const bar = page.locator("#sheet .shbar button[data-a='close']");
  await expect(bar).toHaveCount(1);
  await page.locator("#sheet > div").evaluate((d) => (d.scrollTop = d.scrollHeight));
  await expect(bar).toBeInViewport();
  await bar.click();
  await expect(page.locator("#sheet")).toBeHidden();
  // kurze Fenster ohne Aufklappbares bleiben ohne zusätzliche Leiste
  await page.evaluate(() => sheet('<h1>Kurz</h1><p>Text</p><button data-a="close">Schließen</button>'));
  await expect(page.locator("#sheet .shbar")).toHaveCount(0);
  expect(g.errors).toEqual([]);
});
