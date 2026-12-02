// Antwortqualität (ab 2.20): inhaltliche Prüfung, nicht nur technische Funktion.
// - Was erhält das Modell? Konkrete Aufgaben in begründeter Rangfolge (Frist, Priorität, Abhängigkeit, Zielbezug);
//   Ziele getrennt nach aktuellem operativem Ziel, Kennzahl-Zielen, langfristigen Zielen und Unternehmenszweck.
// - Erkennt die App allgemeine Antworten (nur Anzahl, allgemeine Tipps; Zweck statt aktuellem Ziel) und lässt sie einmal
//   gezielt überarbeiten? Gute Antworten ohne zweiten Aufruf (spart Kontingent).
// - Datensparsam: nichts Vertrauliches, keine Kontaktdaten.
// Künstliche Daten; Modell ist eine Attrappe (Logik des echten KI-Workers).
import { test, expect } from "@playwright/test";
import { setupVoice } from "./voice-fakes.mjs";
import { v2State } from "./fixtures.mjs";

const T0 = Date.UTC(2026, 2, 1);
function state() {
  const s = v2State();
  s.tasks = [
    { id: "ta", title: "Raumbuchung für Meetup klären", prio: "hoch", area: "Meetup", due: "2026-03-08", done: false, updatedAt: T0 },
    { id: "tb", title: "Instagram-Story planen", prio: "niedrig", area: "Marketing", due: "2026-03-20", done: false, updatedAt: T0 },
    { id: "tc", title: "Flyer drucken lassen", prio: "mittel", area: "Marketing", due: "2026-03-11", after: "ta", done: false, updatedAt: T0 },
    { id: "td", title: "Sponsorenliste anlegen", prio: "mittel", area: "Vertrieb", due: "", done: false, updatedAt: T0 },
    { id: "te", title: "Rückruf an max@example.invalid wegen Kooperation", prio: "mittel", area: "Vertrieb", due: "2026-03-25", done: false, updatedAt: T0 },
    { id: "tf", title: "Alte Aufgabe", prio: "hoch", area: "App", due: "2026-03-01", done: true, updatedAt: T0 },
  ];
  s.memory.push(
    { id: "g1", cat: "Ziele", title: "Zwei Sponsoren gewinnen bis April 2026", text: "Für die Finanzierung der Frühjahrs-Meetups", status: "confirmed", date: "2026-03-01", reason: "", result: "", private: false, active: true, createdAt: T0, updatedAt: T0 },
    { id: "g2", cat: "Ziele", title: "Größte Kontakt-Community der Region werden", text: "Langfristige Richtung", status: "confirmed", date: "2025-01-10", reason: "", result: "", private: false, active: true, createdAt: T0, updatedAt: T0 },
    { id: "g3", cat: "Ziele", title: "Geheimes Ziel Übernahme Konkurrent", text: "vertraulich", status: "confirmed", date: "2026-03-05", reason: "", result: "", private: true, active: true, createdAt: T0, updatedAt: T0 },
  );
  return s;
}
const FREI = { aufgaben: true, kennzahlen: true, gedaechtnis: true };
const lastUser = (input) => input.messages.at(-1).content;

test("Datenlage bei „Welche Aufgaben stehen an?“: konkrete Aufgaben in begründeter Rangfolge, Blockiertes getrennt, keine Kontaktdaten, nichts Vertrauliches", async ({ page }) => {
  await setupVoice(page, { state: state(), freigaben: FREI });
  const r = await page.evaluate(async () => {
    S.studio.brand.concept = "Meetups, bei denen Menschen neue Kontakte knüpfen";
    const dl = await kiDatenlage((await kiCfg()), answerMode("Welche Aufgaben stehen aktuell an?"), "Welche Aufgaben stehen aktuell an?", userIntent("Welche Aufgaben stehen aktuell an?"));
    return { text: dl.text, focus: dl.focus };
  });
  expect(r.focus).toMatchObject({ aufgaben: true });
  const t = r.text;
  expect(t.startsWith("### aufgaben\n")).toBe(true); // Schwerpunkt zuerst
  const ranked = [...t.matchAll(/^\[Fakt\] (\d+)\. „([^“]+)“ – (.*)$/gm)].map((m) => ({ n: Number(m[1]), title: m[2], why: m[3] }));
  expect(ranked[0]).toMatchObject({ title: "Raumbuchung für Meetup klären" });
  expect(ranked[0].why).toContain("überfällig seit 2 Tagen");
  expect(ranked[0].why).toContain("Priorität hoch");
  expect(ranked[0].why).toContain("1 weitere Aufgabe wartet darauf");
  const sp = ranked.find((x) => x.title === "Sponsorenliste anlegen");
  expect(sp.why).toContain("zahlt auf das Ziel „Zwei Sponsoren gewinnen bis April 2026“ ein");
  expect(ranked.findIndex((x) => x.title === "Sponsorenliste anlegen")).toBeLessThan(ranked.findIndex((x) => x.title === "Instagram-Story planen"));
  expect(ranked.some((x) => x.title === "Flyer drucken lassen")).toBe(false); // blockiert → nicht in der Rangfolge
  expect(t).toContain("Noch blockiert: „Flyer drucken lassen“ (wartet auf „Raumbuchung für Meetup klären“");
  expect(t).not.toContain("Alte Aufgabe"); // erledigt
  expect(t).not.toContain("example.invalid"); // Kontaktdaten entfernt
  expect(t).not.toContain("Geheimes Ziel");
  expect(t.length).toBeLessThanOrEqual(5000);
});

test("Datenlage bei Zielfragen: aktuelles operatives Ziel, Kennzahl-Ziel, langfristige Ziele und Zweck klar getrennt; Vertrauliches nie", async ({ page }) => {
  await setupVoice(page, { state: state(), freigaben: FREI });
  const t = await page.evaluate(async () => {
    S.studio.brand.concept = "Meetups, bei denen Menschen neue Kontakte knüpfen";
    S.studio.brand.goals = [];
    const q = "Was ist aktuell unser wichtigstes Unternehmensziel?";
    return (await kiDatenlage(await kiCfg(), answerMode(q), q, userIntent(q))).text;
  });
  expect(t.startsWith("### ziele\n")).toBe(true);
  expect(t).toContain("WICHTIGSTES AKTUELLES (OPERATIVES) ZIEL: Zwei Sponsoren gewinnen bis April 2026");
  expect(t).toContain("Kennzahl-Ziel: Neue Registrierungen pro Woche 15");
  expect(t).toMatch(/Langfristige Ziele \(Richtung, kein aktueller Schwerpunkt\): .*Größte Kontakt-Community der Region werden/);
  expect(t).toContain("Unternehmenszweck (dauerhaft – KEIN aktuelles Ziel): Meetups, bei denen Menschen neue Kontakte knüpfen");
  expect(t).not.toContain("Geheimes Ziel");
  // ohne aktuelles Ziel: ausdrücklicher Hinweis statt Ersatz durch den Zweck
  const t2 = await page.evaluate(async () => {
    S.memory = S.memory.filter((m) => m.cat !== "Ziele" || m.id === "g2"); // nur noch das langfristige Ziel
    S.metrics.forEach((m) => (m.goal = ""));
    const q = "Was ist unser wichtigstes Ziel?";
    return (await kiDatenlage(await kiCfg(), answerMode(q), q, userIntent(q))).text;
  });
  expect(t2).toContain("Kein aktuelles operatives Ziel im Gedächtnis hinterlegt");
});

test("Allgemeine Antwort auf die Aufgabenfrage wird erkannt und einmal gezielt überarbeitet – Ergebnis nennt die konkreten Aufgaben", async ({ page }) => {
  const GENERIC = "Du hast derzeit 5 offene Aufgaben. Am besten priorisierst du nach Wichtigkeit und Dringlichkeit und arbeitest sie nacheinander ab.";
  const GOOD = "[Fakt] 1. Raumbuchung für Meetup klären – seit zwei Tagen überfällig, hohe Priorität, der Flyer wartet darauf. Damit fängst du heute an.\n[Fakt] 2. Sponsorenliste anlegen – zahlt direkt auf dein Ziel ein, bis April zwei Sponsoren zu gewinnen.\n[Fakt] 3. Rückruf wegen Kooperation – Frist 25.3.";
  const { calls } = await setupVoice(page, { state: state(), freigaben: FREI, chat: (n) => ({ response: n === 1 ? GENERIC : GOOD }) });
  await page.evaluate(() => chatSend("Welche Aufgaben stehen aktuell an?", "text"));
  await expect.poll(() => calls.chat).toBe(2);
  const first = lastUser(calls.inputs[0]);
  expect(first).toContain("### aufgaben");
  expect(first).toContain("SCHWERPUNKT AUFGABEN");
  const second = lastUser(calls.inputs[1]);
  expect(second).toContain("Nenne die konkreten offenen Aufgaben aus der Datenlage mit Titel");
  expect(second).toContain("„Raumbuchung für Meetup klären“");
  await expect.poll(() => page.evaluate(() => S.chatMsgs.at(-1).text)).toContain("Raumbuchung für Meetup klären");
  // nichts Vertrauliches und keine Kontaktdaten in irgendeiner Anfrage
  const all = JSON.stringify(calls.inputs);
  expect(all).not.toContain("Geheimes Ziel");
  expect(all).not.toContain("example.invalid");
});

test("Zweck statt aktuellem Ziel wird erkannt und überarbeitet; gute Antworten ohne zweiten Aufruf", async ({ page }) => {
  const PURPOSE = "Unser wichtigstes Ziel ist es, Menschen zusammenzubringen, die neue Kontakte suchen.";
  const GOAL = "Dein wichtigstes aktuelles Ziel: zwei Sponsoren bis April 2026 gewinnen – zur Finanzierung der Frühjahrs-Meetups. Das ist enger als der Zweck von Vivalink (Menschen verbinden) und die langfristige Richtung (größte Kontakt-Community der Region).";
  const { calls } = await setupVoice(page, { state: state(), freigaben: FREI, chat: (n) => ({ response: n === 1 ? PURPOSE : n === 2 ? GOAL : "Kurz gesagt: Im Moment zählt vor allem, die zwei Sponsoren bis April 2026 zu gewinnen; die Sponsorenliste ist dafür der nächste Schritt." }) });
  await page.evaluate(() => chatSend("Was ist aktuell unser wichtigstes Unternehmensziel?", "text"));
  await expect.poll(() => calls.chat).toBe(2);
  expect(lastUser(calls.inputs[0])).toContain("SCHWERPUNKT ZIELE");
  expect(lastUser(calls.inputs[1])).toContain("Nenne als aktuelles Ziel das operative Ziel aus der Datenlage („Zwei Sponsoren gewinnen bis April 2026");
  await expect.poll(() => page.evaluate(() => S.chatMsgs.at(-1).text)).toContain("zwei Sponsoren bis April 2026");
  // Gute Antwort gleich beim ersten Mal → kein Nachfass-Aufruf
  const n = calls.chat;
  await page.evaluate(() => chatSend("Und was ist das wichtigste Ziel gerade?", "text"));
  await expect.poll(() => calls.chat).toBeGreaterThan(n);
  await page.waitForTimeout(300);
  expect(calls.chat).toBe(n + 1);
});

test("Prüfregeln: Erkennung konkreter Aufgaben und Ziele (gute vs. allgemeine Antworten), Aufträge sind kein Aufgaben-Schwerpunkt", async ({ page }) => {
  await setupVoice(page, { state: state(), freigaben: FREI });
  const r = await page.evaluate(async () => {
    const q = "Welche Aufgaben stehen an?";
    const dl = await kiDatenlage(await kiCfg(), answerMode(q), q, userIntent(q));
    const gq = "Was ist unser aktuelles Ziel?";
    const gl = await kiDatenlage(await kiCfg(), answerMode(gq), gq, userIntent(gq));
    const a = "Lege eine Aufgabe an: Getränke bestellen";
    return {
      gut: focusFlaws("Zuerst die Raumbuchung für das Meetup klären (überfällig), dann die Sponsorenliste anlegen.", dl.focus, dl.text).length,
      allgemein: focusFlaws("Priorisiere deine Aufgaben nach Dringlichkeit.", dl.focus, dl.text).length,
      zielGut: focusFlaws("Aktuell: zwei Sponsoren bis April gewinnen.", gl.focus, gl.text).length,
      zielZweck: focusFlaws("Wir bringen Menschen zusammen.", gl.focus, gl.text).length,
      auftrag: (await kiDatenlage(await kiCfg(), answerMode(a), a, userIntent(a))).focus,
      erkennung: ["Was ist aktuell unser wichtigstes Unternehmensziel?", "Welche Quartalsziele haben wir?", "Wer ist unsere Zielgruppe?", "Ist das zielführend?", "Welche Strategie verfolgen wir?"].map((x) => kiFocus(x).ziele),
    };
  });
  expect(r).toMatchObject({ gut: 0, allgemein: 1, zielGut: 0, zielZweck: 1, auftrag: { aufgaben: false, ziele: false }, erkennung: [true, true, false, false, true] });
});
