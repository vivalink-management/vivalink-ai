// Phase 2 – Gesprächsgedächtnis (ab 2.14): Vorschläge aus eigenen Nachrichten (lokal), Dubletten/Widersprüche,
// Auswahl relevanter Erinnerungen je Frage (nicht das ganze Gedächtnis; nur freigegeben; nie vertraulich), Lernen aus
// Maßnahmen, KI-Auswertung eines Chats auf Tippen, Pflege (veraltet/ungeprüft/doppelt), Löschen, Datenschutzhinweis.
// Nur künstliche Daten; KI-Gegenstelle mit Attrappe.
import { test, expect } from "@playwright/test";
import { state } from "./helpers.mjs";
import { setupVoice, msgCount } from "./voice-fakes.mjs";

const ask = async (page, q) => {
  const n = await msgCount(page);
  await page.fill("#chatIn", q);
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => msgCount(page)).toBe(n + 2);
  return page.evaluate(() => S.chatMsgs.at(-1));
};
const live = (s) => s.memory.filter((m) => m.active !== false && !m.deleted && !m.kind);

test("Vorschläge aus eigenen Nachrichten: nur durch Tippen gespeichert; Fragen ergeben nichts; Dublette nicht erneut; Widerspruch ersetzt alten Eintrag (Verlauf, Rückgängig)", async ({ page }) => {
  await setupVoice(page, { ki: false });
  await page.click('button[data-a="chatNew"]');
  const n0 = live(await state(page)).length;
  let m = await ask(page, "Wir haben entschieden, die Meetups ab jetzt immer donnerstags zu machen.");
  const sg = m.actions.find((a) => a.type === "memory.add");
  expect(sg).toMatchObject({ status: "vorschlag", args: { art: "entscheidung", cat: "Entscheidung" } });
  expect(sg.title).toContain("(Entscheidung)");
  expect(live(await state(page)).length).toBe(n0); // nicht automatisch gespeichert
  const last = page.locator(".msg.ai .bub").last();
  await last.locator('button[data-a="chatAct"]').click();
  await expect(last.locator(".ca")).toContainText("✅ erledigt");
  let s = await state(page);
  const dec = live(s).find((x) => /donnerstags/.test(x.title));
  expect(dec).toMatchObject({ art: "entscheidung", status: "confirmed", private: false });
  // Fragen und Verneinungen ergeben keine Vorschläge
  m = await ask(page, "Sollten wir die Meetups lieber am Wochenende machen?");
  expect((m.actions || []).filter((a) => a.type === "memory.add")).toEqual([]);
  // gleiche Aussage erneut → keine Dublette
  m = await ask(page, "Wir haben entschieden, die Meetups ab jetzt immer donnerstags zu machen.");
  expect((m.actions || []).filter((a) => a.type === "memory.add")).toEqual([]);
  // Widerspruch (anderer Wochentag) → Vorschlag ersetzt den alten Eintrag
  m = await ask(page, "Wir haben entschieden, die Meetups ab jetzt immer mittwochs zu machen.");
  const up = m.actions.find((a) => a.type === "memory.add");
  expect(up.args.replaces).toBe(dec.id);
  expect(up.note).toContain("Möglicher Widerspruch");
  const last2 = page.locator(".msg.ai .bub").last();
  await last2.locator('button[data-a="chatAct"]').click();
  await expect(last2.locator(".ca")).toContainText("✅ erledigt");
  s = await state(page);
  expect(s.memory.find((x) => x.id === dec.id)).toMatchObject({ active: false });
  const neu = live(s).find((x) => /mittwochs/.test(x.title));
  expect(neu).toMatchObject({ supersedes: dec.id, art: "entscheidung" });
  // Rückgängig stellt den alten Eintrag wieder her
  await page.waitForTimeout(1100); // Schutz gegen Doppeltippen
  await last2.locator('button[data-a="chatUndo"]').click();
  await expect(last2.locator(".ca")).toContainText("rückgängig gemacht");
  s = await state(page);
  expect(s.memory.find((x) => x.id === dec.id)).toMatchObject({ active: true });
  expect(s.memory.find((x) => x.id === neu.id)).toMatchObject({ deleted: true });
});

test("Relevante Erinnerungen je Frage: nur bei Freigabe, nie vertraulich, nicht das ganze Gedächtnis; Entscheidungen und Maßnahmen-Ergebnisse fließen in Beratung ein", async ({ page }) => {
  const { calls } = await setupVoice(page, { freigaben: { gedaechtnis: true, aufgaben: true }, chat: () => ({ response: "[Empfehlung] Option A (0 €, 2 Stunden) … Option B (50 €, 5 Stunden) … weil … Erster Schritt diese Woche … Erfolg messen nach 4 Wochen." }) });
  await page.evaluate(async () => {
    const add = (o) => S.memory.push({ id: uid(), status: "confirmed", active: true, private: false, date: "2026-03-01", createdAt: Date.now(), text: "", ...o });
    add({ cat: "Entscheidung", art: "entscheidung", title: "Meetups finden immer donnerstags statt", reason: "Testgrund: Ort hat dann Platz" });
    add({ cat: "Ziele", art: "ziel", title: "Bis Sommer 15 Registrierungen pro Woche" });
    add({ cat: "Finanzen", title: "Vertrauliche Testzahl zum Budget", private: true });
    add({ cat: "Webseite", title: "Impressum steht im Fußbereich" });
    const t = { id: "msr1", title: "Erinnerung am Vortag verschicken", prio: "mittel", area: "Meetup", due: "", done: true, measure: { checkAt: "2026-03-05", outcome: "wirksam" } };
    touch(t);
    S.tasks.push(t);
    await save();
  });
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Was sollten wir am nächsten Meetup verbessern?");
  const sys = calls.inputs[0].messages[0].content;
  expect(sys).toContain("RELEVANTE ERINNERUNGEN");
  expect(sys).toContain("[Entscheidung, 1.3.2026, bestätigt] Meetups finden immer donnerstags statt (Grund: Testgrund: Ort hat dann Platz)");
  expect(sys).toContain("Erfahrung aus Maßnahme");
  expect(sys).toContain("Erinnerung am Vortag verschicken: hat gewirkt");
  expect(sys).toContain("Unwirksames nicht erneut empfehlen");
  expect(sys).not.toContain("Vertrauliche Testzahl");
  expect(sys).not.toContain("Impressum steht im Fußbereich"); // nicht relevant → nicht übermittelt
  expect(m.text).toContain("Gedächtnis");
  // ohne Freigabe des Gedächtnisses keine Erinnerungen
  await page.evaluate(() => kvPut("ki-config", { on: true, freigaben: {} }));
  const n = calls.inputs.length;
  await ask(page, "Und was sollten wir beim Meetup-Ort ändern?");
  expect(calls.inputs[n].messages[0].content).not.toContain("RELEVANTE ERINNERUNGEN");
});

test("KI-Auswertung eines Chats nur auf Tippen: Dubletten aussortiert, Widerspruch als Ersetzen markiert, nur Angekreuztes gespeichert", async ({ page }) => {
  const { calls } = await setupVoice(page, {
    chat: (n, body) =>
      body.messages[0].content.startsWith("Du wertest ein Gespräch")
        ? { response: JSON.stringify({ eintraege: [{ art: "entscheidung", titel: "Meetups finden immer donnerstags statt", text: "" }, { art: "entscheidung", titel: "Meetups finden immer freitags statt", text: "Testtext" }, { art: "praeferenz", titel: "Keine bezahlte Werbung im ersten Jahr", text: "", grund: "kleines Budget" }, { art: "ziel", titel: "x" }] }) }
        : { response: "[Empfehlung] Antwort." },
  });
  await page.evaluate(async () => {
    S.memory.push({ id: uid(), cat: "Entscheidung", art: "entscheidung", title: "Meetups finden immer donnerstags statt", text: "", status: "confirmed", active: true, private: false, date: "2026-03-01", createdAt: 1 });
    await save();
  });
  await page.click('button[data-a="chatNew"]');
  await ask(page, "Wie planen wir die nächsten Treffen?");
  const before = calls.chat;
  await page.click('button[data-a="chatMenu"]');
  await page.click('#sheet button[data-a="chatMemX"]');
  await expect(page.locator("#sheet")).toContainText("Keine bezahlte Werbung im ersten Jahr");
  expect(calls.chat).toBe(before + 1); // genau ein Modellaufruf
  const cards = page.locator("#sheet .mx");
  await expect(cards).toHaveCount(2); // Dublette und zu kurzer Titel aussortiert
  await expect(page.locator("#sheet")).toContainText("Ersetzt (möglicher Widerspruch): „Meetups finden immer donnerstags statt“");
  await cards.nth(0).uncheck(); // Widerspruch nicht übernehmen
  await page.click('#sheet button[data-a="chatMemXSave"]');
  const s = await state(page);
  expect(live(s).map((m) => m.title)).toEqual(expect.arrayContaining(["Meetups finden immer donnerstags statt", "Keine bezahlte Werbung im ersten Jahr"]));
  expect(live(s).some((m) => /freitags/.test(m.title))).toBe(false);
  expect(live(s).find((m) => m.title === "Keine bezahlte Werbung im ersten Jahr")).toMatchObject({ art: "praeferenz", status: "confirmed", reason: "kleines Budget" });
});

test("Gedächtnis-Ansicht: Art, Prüfbedarf (veraltet/ungeprüft/doppelt), Bestätigen, Löschen (zweimal tippen) – Gelöschtes nicht mehr in Auswahl und Profil", async ({ page }) => {
  await setupVoice(page, { ki: false });
  await page.evaluate(async () => {
    const add = (o) => S.memory.push({ id: o.id || uid(), status: "confirmed", active: true, private: false, createdAt: Date.now(), text: "", ...o });
    add({ id: "alt", cat: "Geschäftsmodell", title: "Testangebot alte Beschreibung", date: "2025-01-01" });
    add({ id: "ung", cat: "Marketing", art: "annahme", title: "Testannahme Plakate wirken", status: "estimate", date: "2026-03-01" });
    add({ id: "d1", cat: "Meetup", title: "Testort ist das Café am Markt", date: "2026-03-01" });
    add({ id: "d2", cat: "Meetup", title: "Testort ist das Café am Markt.", date: "2026-03-02" });
    await save();
  });
  await page.click('nav button[data-id="memory"]');
  await expect(page.locator("#memCare")).toContainText("vielleicht veraltet");
  await expect(page.locator("#memCare")).toContainText("ungeprüft");
  await expect(page.locator("#memCare")).toContainText("Dublette");
  await expect(page.locator('[data-mid="ung"] .chip')).toContainText("Annahme");
  await expect(page.locator('[data-mid="alt"] .mem-chk')).toContainText("veraltet?");
  await page.click('[data-mid="ung"] button[data-a="memOk"]');
  expect((await state(page)).memory.find((m) => m.id === "ung").status).toBe("confirmed");
  await page.click('#memCare button[data-a="memChk"]');
  // nur Prüfbedarf: veraltet, zwei Dubletten (und Ungeprüftes aus den Testdaten) – das bestätigte „ung“ nicht mehr
  for (const id of ["alt", "d1", "d2"]) await expect(page.locator(`[data-mid="${id}"]`)).toHaveCount(1);
  await expect(page.locator('[data-mid="ung"]')).toHaveCount(0);
  const ids = await page.locator("[data-mid]").evaluateAll((l) => l.map((e) => e.dataset.mid));
  const chk = await page.evaluate((ids) => ids.every((id) => { const m = S.memory.find((x) => x.id === id); return memCheck(m).length || memDupes().some((p) => p.includes(m)); }), ids);
  expect(chk).toBe(true);
  await page.click('[data-mid="d2"] button[data-a="memDel"]');
  await expect(page.locator("#toast")).toContainText("Nochmal tippen");
  await page.click('[data-mid="d2"] button[data-a="memDel"]');
  await expect(page.locator('[data-mid="d2"]')).toHaveCount(0);
  const s = await state(page);
  expect(s.memory.find((m) => m.id === "d2")).toMatchObject({ deleted: true, active: false });
  expect(await page.evaluate(() => profileDraft())).not.toContain("Café am Markt."); // Gelöschtes nicht im Profil-Entwurf
  expect(await page.evaluate(() => memDupes().length)).toBe(0);
  expect(await page.evaluate(() => ACTIONS.some((a) => a.name === "memory.delete" && a.by === "gruender"))).toBe(true);
});

test("Beratung: fehlen Kosten und Zeitaufwand → Nachfass; Kennzahl ohne Quelle/Stand → Nachfass", async ({ page }) => {
  const OHNE = "[Empfehlung] Option A: Erinnerungen. Option B: Warteliste. Ich empfehle A, weil es wirkt. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen.";
  const MIT = "[Empfehlung] Option A: Erinnerungen (0 €, 1 Stunde). Option B: Warteliste (0 €, 3 Stunden). Ich empfehle A, weil es wirkt. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen.";
  const { calls } = await setupVoice(page, { chat: (n) => (n === 1 ? { response: OHNE } : { response: MIT }) });
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Was können wir tun, damit weniger Leute absagen?");
  expect(calls.inputs[0].messages[0].content).toContain("geschätzten Kosten in Euro und Zeitaufwand in Stunden");
  expect(calls.inputs[1].messages.at(-1).content).toContain("geschätzte Kosten (€) und Zeitaufwand (Stunden) je Option");
  expect(m.text).toContain("0 €, 1 Stunde");
  // Kennzahl ohne Quelle/Stand
  const { calls: c2 } = await setupVoice(page, { freigaben: { kennzahlen: true }, chat: (n) => (n === 1 ? { response: "[Fakt] Wir haben 9 neue Registrierungen pro Woche, das ist ein gutes Zeichen für die weitere Entwicklung." } : { response: "[Fakt] 9 neue Registrierungen pro Woche (eigene Eingabe, Stand 8.1.2026)." }) });
  await page.click('button[data-a="chatNew"]');
  const m2 = await ask(page, "Wie entwickeln sich die Registrierungen?");
  expect(c2.inputs[1].messages.at(-1).content).toContain("Nenne bei jeder Kennzahl Quelle und Stand");
  expect(m2.text).toContain("Stand 8.1.2026");
});

test("Historische Registrierungen getrennt: eigene Kennzahl, Hinweis bei Widerspruch; ältere Zustände bekommen sie automatisch", async ({ page }) => {
  await setupVoice(page, { ki: false });
  const r = await page.evaluate(async () => {
    const m = (k) => S.metrics.find((x) => x.key === k);
    addVal(m("reg_hist").id, { date: "2026-03-01", value: 340, status: "confirmed", src: "manual" });
    addVal(m("reg_total").id, { date: "2026-03-09", value: 340, status: "confirmed", src: "manual" });
    addVal(m("reg_total").id, { date: "2026-03-10", value: 2, status: "confirmed", src: "verwaltung-v2", real: true });
    return kiKennzahlen().map((b) => b.t).join("\n");
  });
  expect(r).toMatch(/Registrierungen der früheren Plattform \(historisch\): 340 · Zeitraum: historisch, frühere Vivalink-Plattform/);
  expect(r).toMatch(/Gesamtzahl der Registrierungen: 2 · Zeitraum: Bestand seit Zählbeginn 30\.11\.2026 in der NEUEN App/);
  expect(r).toContain("Möglicherweise sind historische Registrierungen der früheren Plattform als eigene Eingabe erfasst");
  expect(await page.evaluate(() => KI_SYSTEM)).toContain("Historische Registrierungen der früheren Vivalink-Plattform und Registrierungen in der neuen App");
});

test("Datenschutzhinweis unter „Mehr“ beschreibt die tatsächliche Datenverarbeitung", async ({ page }) => {
  await setupVoice(page, { ki: true });
  await page.click('nav button[data-id="more"]');
  const p = page.locator("#privacy");
  await expect(p).toContainText("Ende-zu-Ende-verschlüsselt");
  await expect(p).toContainText("Cloudflare Workers AI");
  await expect(p).toContainText("Vertrauliche Gedächtniseinträge werden nie übermittelt");
  await expect(p).toContainText("schreibt nichts dorthin");
  await expect(page.locator("#app")).not.toContainText("Nichts wird an einen Server gesendet");
});
