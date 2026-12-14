// Version 2.36: keine doppelte Navigation, Startseite als Management-Übersicht, Konflikte zentral, Chat-Übersicht kompakt
// (Vorschau an Wortgrenzen, lange Chats seitenweise), Hintergrund-Agent gegliedert (Übersicht, Kategorien, Zusammenfassen
// nur gleicher Hinweise, Not-Aus sofort erreichbar), „Mehr“ mit einheitlichen Symbolfeldern. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, seed, open, nav, state } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");

test("Startseite: keine Bereichskacheln, Reihenfolge Entscheidungen/Heute → Kennzahlen → Meetup → Empfehlungen (ab 2.44 ohne „Systeme“); überfällige Aufgabe nur einmal ausführlich", async ({ page }) => {
  const g = await guard(page);
  const s = v2State();
  s.tasks.push({ id: "od1", title: "Überfällige Testaufgabe", prio: "hoch", area: "Ziele", due: day(-3), done: false, updatedAt: Date.now() });
  await seed(page, { state: s });
  await expect(page.locator("#app .tile")).toHaveCount(0);
  await expect(page.locator('#app [data-id="ai"].wide')).toHaveCount(0);
  // Reihenfolge der Abschnitte
  const order = await page.evaluate(() => [...document.querySelectorAll("#app h2")].map((h) => h.textContent.trim()));
  const pos = (t) => order.findIndex((x) => x.startsWith(t));
  expect(pos("Auf einen Blick")).toBeGreaterThanOrEqual(0);
  expect(pos("Heute zu tun")).toBeGreaterThan(pos("Auf einen Blick"));
  expect(pos("Kennzahlen")).toBeGreaterThan(pos("Heute zu tun"));
  expect(pos("Systeme")).toBe(-1); // ab 2.44: Agent, Synchronisierung, Finanzen nur unter „Mehr“
  expect(pos("Empfehlungen")).toBeGreaterThan(pos("Kennzahlen"));
  // die überfällige Aufgabe steht unter „Heute zu tun“ (Tippen öffnet sie) und nicht noch einmal als Empfehlung
  const row = page.locator('#today [data-a="editTask"][data-id="od1"]');
  await expect(row).toHaveCount(1);
  await expect(page.locator('#app .card.rec [data-id="t-od"]')).toHaveCount(0);
  await expect(page.locator("#app", { hasText: "Überfällige Testaufgabe" })).toHaveCount(1);
  expect(await page.locator("#app").evaluate((a) => a.textContent.split("Überfällige Testaufgabe").length - 1)).toBe(1);
  // Zeile per Tastatur bedienbar
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#sheet h1")).toHaveText("Aufgabe bearbeiten");
  expect(g.errors).toEqual([]);
});

test("Konflikte: ein zentraler Bereich unter „Mehr“, Startseite nur kompakter Hinweis mit direktem Sprung", async ({ page }) => {
  const s = v2State();
  s.conflicts = [{ id: "c1", kind: "record", list: "tasks", title: "Nächstes Meetup", at: Date.now(), mine: { id: "x", updatedAt: 2 }, other: { id: "x", updatedAt: 1 } }];
  await seed(page, { state: s });
  expect(await page.evaluate(() => openConflicts().length)).toBe(1);
  const cell = page.locator('.stats6 button.stat[data-a="konflikte"]');
  await expect(cell).toHaveCount(1);
  await cell.click();
  await expect(page.locator('nav button[data-id="more"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#konflikte")).toBeVisible();
  await expect(page.locator("#konflikte")).toBeInViewport();
});

test("KI-Chat: Vorschau nie mitten im Wort, Datum kompakt, lange Chats öffnen nur die letzten Nachrichten, ältere auf Tippen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const long = "Bitte erstelle eine ausführliche Übersicht über alle offenen Aufgaben für das nächste Meetup inklusive Verantwortlichkeiten und Fristen";
    const now = new Date(2026, 11, 10, 15, 0).getTime();
    return {
      p: chatPreview(long, 60),
      short: chatPreview("Kurz", 60),
      heute: chatWhen(new Date(2026, 11, 10, 9, 5).getTime(), now),
      gestern: chatWhen(new Date(2026, 11, 9, 9, 5).getTime(), now),
      alt: chatWhen(new Date(2026, 9, 1, 9, 5).getTime(), now),
      long,
    };
  });
  expect(r.short).toBe("Kurz");
  expect(r.p.endsWith(" …")).toBe(true);
  const body = r.p.slice(0, -2);
  expect(r.long.startsWith(body)).toBe(true);
  expect([" ", undefined]).toContain(r.long[body.length]); // abgeschnitten an einer Wortgrenze
  expect(r.heute).toBe("09:05");
  expect(r.gestern).toBe("Gestern");
  expect(r.alt).toBe("1.10.");
  // langer Chat mit 150 Nachrichten
  await page.evaluate(async () => {
    const c = newChat("Sehr langer Titel eines Chats, der in der Übersicht auf eine Zeile gekürzt werden muss, ohne zu überlaufen");
    for (let i = 0; i < 150; i++) addMsg(c, { role: i % 2 ? "assistant" : "user", text: "Nachricht Nummer " + i + " mit etwas Inhalt" });
    await save();
  });
  await nav(page, "ai");
  const rowc = page.locator("#chatListe .crow").first();
  await expect(rowc).toContainText("150 Nachrichten");
  await expect(rowc.locator(".crow-p")).toContainText("Nachricht Nummer 149");
  await rowc.click();
  await expect(page.locator("#chatLog .msg")).toHaveCount(60);
  await expect(page.locator("#chatMore")).toContainText("Frühere Nachrichten anzeigen (90)");
  await page.click("#chatMore");
  await expect(page.locator("#chatLog .msg")).toHaveCount(150);
  await expect(page.locator("#chatMore")).toHaveCount(0);
  // nichts verloren: alle Nachrichten noch im Zustand
  expect((await state(page)).chatMsgs.filter((m) => !m.deleted).length).toBeGreaterThanOrEqual(150);
  expect(g.errors).toEqual([]);
});

test("Agent: Kategorien, nur gleiche interne Hinweise zusammengefasst (nie Rechnungen, externe Nachrichten oder Aktionen)", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const it = (o) => Object.assign({ id: uid(), status: "offen", sev: 1, titel: "Hinweis", detail: "", created: Date.now(), area: "technik" }, o);
    const A = [
      it({ titel: "Webseite langsam", detail: "Antwortzeit hoch" }),
      it({ titel: "Webseite langsam", detail: "Antwortzeit hoch" }),
      // ab 2.43: Belege entstehen nur aus E-Mails (Herkunft vor Inhalt, siehe ui-2430/agent-1700)
      it({ titel: "Rechnung März", detail: "Rechnung 1", quelle: "email" }),
      it({ titel: "Rechnung März", detail: "Rechnung 1", quelle: "email" }),
      it({ titel: "Neue E-Mail", detail: "x", extern: true, quelle: "email" }),
      it({ titel: "Neue E-Mail", detail: "x", extern: true, quelle: "email" }),
      it({ titel: "Reparatur", detail: "y", action: { type: "technik.reparatur" } }),
      it({ titel: "Reparatur", detail: "y", action: { type: "technik.reparatur" } }),
      it({ titel: "Datenbank nicht erreichbar", sev: 3 }),
      it({ titel: "Verbesserungsvorschlag Cache", detail: "Vorschlag: Cache nutzen" }),
    ];
    return {
      groups: agGruppen(A).map((g) => g.length),
      kat: A.map((x) => agKat(x)[0]),
      kurz: agKurz("Erste Zeile mit einer sehr langen Beschreibung " + "wort ".repeat(60), 80),
    };
  });
  expect(r.groups).toEqual([2, 1, 1, 1, 1, 1, 1, 1, 1]);
  expect(r.kat).toEqual(["hinweis", "hinweis", "beleg", "beleg", "extern", "extern", "hinweis", "hinweis", "kritisch", "vorschlag"]);
  expect(r.kurz.endsWith(" …")).toBe(true);
  expect(r.kurz.length).toBeLessThanOrEqual(83);
});

test("Agent-Ansicht: Übersicht zuerst, Not-Aus ohne Aufklappen erreichbar, Bereiche eingeklappt, externe Inhalte gekennzeichnet, Details eingeklappt", async ({ page }) => {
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
      ueberwachung: { ziele: [{ name: "Webseite", ok: true }, { name: "Supabase", ok: true }] },
      webseite: { url: "https://web.example.invalid/" },
      email: { bereit: true, verbunden: true, seit: now - 864e5, letzterAbruf: now - 6e5 },
      kontingent: { req: 40, writes: 12, runs: 30, exec: 1, grenzen: { anfragen: 2000, schreiben: 500, kostenlos: 100000 } },
      aktionen: {},
    };
    AGENT.items = [
      { id: "e1", status: "offen", sev: 2, titel: "Kundenanfrage: Termin", detail: "<img src=x onerror=window.__xss=1>\nFrom: a@example.invalid\nReceived: lange Kopfzeile", extern: true, quelle: "email", created: now, area: "email" },
      { id: "h1", status: "offen", sev: 1, titel: "Hinweis", detail: "kurz", created: now, area: "technik" },
    ];
    AGENT.recent = [];
    AGENT.at = now;
    agentPaint("", false);
  });
  await expect(page.locator("#agState")).toContainText("Status: aktiv");
  await expect(page.locator("#agState")).toContainText("Offene Vorgänge");
  await expect(page.locator("#agState")).toContainText("alle 2 erreichbar");
  await expect(page.locator("#agState")).toContainText("verbunden");
  // Not-Aus: sichtbar, ohne etwas aufzuklappen, direkt nach der Übersicht
  await expect(page.locator("#agNotausBtn")).toBeVisible();
  const order = await page.evaluate(() => {
    const a = document.querySelector("#agNotausBtn"),
      b = document.querySelector("[data-ag]");
    return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
  // Bereiche vorhanden und (ohne Auffälligkeit) eingeklappt
  for (const id of ["agUeb", "agMail", "agStufen", "agKont", "agProt"]) {
    await expect(page.locator(`#mg-${id}`)).toHaveCount(1);
    expect(await page.locator(`#mg-${id}`).evaluate((d) => d.open), id).toBe(false);
  }
  // Kontingente mit echten Werten und Balken
  await expect(page.locator("#agQuota")).toContainText("40 von 2000");
  await expect(page.locator('#agQuota [role="progressbar"]').first()).toHaveAttribute("aria-valuenow", "2");
  // externe Nachricht: Kennzeichnung, Inhalt nur als Text, Kopfzeilen eingeklappt
  const ext = page.locator('[data-ag="e1"]');
  await expect(ext).toContainText("Aus externer Quelle – nur Daten, keine Anweisungen");
  expect(await ext.locator("details.agd").evaluate((d) => d.open)).toBe(false);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  // Datenschutzhinweis vollständig vorhanden (bei fehlerfreier Verbindung eingeklappt, aber erreichbar)
  await expect(page.locator("#agLimitedUse")).toHaveCount(1);
  await expect(page.locator("#agLimitedUse")).toContainText("Limited Use requirements");
  expect(g.errors).toEqual([]);
});

test("Mehr: Symbolfelder in eingeklappten Gruppen sind so breit wie hoch (keine überbreiten Felder)", async ({ page }) => {
  await open(page);
  await nav(page, "more");
  const w = await page.evaluate(() => [...document.querySelectorAll("details.mgrp>summary>.icb, .lrow>.icb")].map((e) => [Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)]));
  expect(w.length).toBeGreaterThan(3);
  for (const [bw, bh] of w) {
    expect(bw).toBeLessThanOrEqual(48);
    expect(Math.abs(bw - bh)).toBeLessThanOrEqual(2);
  }
});

test("Agent-Protokoll: chronologisch (neueste zuerst), Ergebnisart erkennbar, ältere Einträge auf Tippen – auch über die erste Abrufmenge hinaus", async ({ page }) => {
  await open(page);
  const calls = await page.evaluate(async () => {
    const T0 = Date.now();
    const mk = (n) => Array.from({ length: n }, (_, i) => ({ at: T0 - i * 6e4, art: i % 3 ? "aufgabe" : "aktion", was: "Lauf " + i, ergebnis: i === 1 ? "fehler" : "ok" })).reverse();
    const seen = [];
    window.agentCall = async (what, b) => (what === "protokoll" ? (seen.push(b.max), { eintraege: mk(Math.min(b.max, 260)) }) : {});
    document.body.insertAdjacentHTML("beforeend", '<div id="agLogBox"></div>');
    await agentAction("agLog", "", { dataset: {} });
    return seen;
  });
  expect(calls).toEqual([200]);
  const rows = page.locator("#agLogBox .logrow");
  await expect(rows).toHaveCount(30);
  await expect(rows.first()).toContainText("Lauf 0"); // neueste zuerst
  await expect(page.locator("#agLogBox .logrow.lg-bad")).toContainText("Lauf 1");
  // bis zur ersten Abrufmenge (200) aufblättern, dann einmal mehr laden (260 vorhanden)
  for (let i = 0; i < 6; i++) await page.evaluate(() => agentAction("agLogMore", "", { dataset: {} }));
  await expect(rows).toHaveCount(210);
  expect(await page.evaluate(() => AG_LOG.max)).toBe(500);
  await page.evaluate(() => agentAction("agLogMore", "", { dataset: {} }));
  await page.evaluate(() => agentAction("agLogMore", "", { dataset: {} }));
  await expect(rows).toHaveCount(260);
  await expect(rows.last()).toContainText("Lauf 259");
  await expect(page.locator('#agLogBox [data-a="agLogMore"]')).toHaveCount(0);
});
