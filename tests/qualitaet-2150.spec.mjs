// Praxistest 2.14 (Gründer) → allgemeine Verbesserungen 2.15 (keine Sonderlösungen für einzelne Fragen):
// historische Daten, mehrteilige Fragen, fehlende Informationen, Wiederholung über Chats und Allgemeinplätze,
// Kosten mit Rechnung, kostenlose/vorhandene Mittel zuerst, Kennzeichnung; gleiche Regeln in den Arbeitsaufträgen an
// ChatGPT/Claude. Nur künstliche Daten; KI-Gegenstelle mit Attrappe (kein Kontingent).
import { test, expect } from "@playwright/test";
import { setupVoice, msgCount } from "./voice-fakes.mjs";

const ask = async (page, q) => {
  const n = await msgCount(page);
  await page.fill("#chatIn", q);
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => msgCount(page)).toBe(n + 2);
  return page.evaluate(() => S.chatMsgs.at(-1));
};
const GOOD = "[Empfehlung] Option A: Erinnerung als Instagram-Story am Vortag (0 €, 1 Stunde). Option B: Kurzumfrage nach dem Meetup mit ChatGPT Plus formulieren (0 €, 2 Stunden). Ich empfehle A, weil sie kostenlos ist und sofort wirkt. Erster Schritt diese Woche: Story-Vorlage im Studio anlegen. Erfolg messen nach 4 Wochen an den Absagen. Was fehlt: nichts Wesentliches.";
/* Verlauf: Registrierungen über Monate (eigene Eingaben, teils „Früherer Stand“) */
async function history(page) {
  await page.evaluate(async () => {
    const m = (k) => S.metrics.find((x) => x.key === k);
    for (const x of S.metrics) x.entries = [];
    addVal(m("reg_hist").id, { date: "2025-06-30", value: 180, status: "old", src: "manual" });
    addVal(m("reg_hist").id, { date: "2025-12-31", value: 340, status: "old", src: "manual" });
    addVal(m("reg_week").id, { date: "2025-11-10", value: 4, status: "confirmed", src: "manual" });
    addVal(m("reg_week").id, { date: "2026-01-12", value: 6, status: "confirmed", src: "manual" });
    addVal(m("reg_week").id, { date: "2026-02-09", value: 7, status: "confirmed", src: "manual" });
    addVal(m("reg_week").id, { date: "2026-03-09", value: 9, status: "confirmed", src: "manual" });
    await save();
  });
}

test("Historische Daten: frühere Stände gelten nicht mehr als „keine Daten“, Verlauf über Monate geht an die KI; Zahlen aus dem Gedächtnis (nicht vertraulich) bei Analysen", async ({ page }) => {
  const { calls } = await setupVoice(page, { freigaben: { kennzahlen: true, gedaechtnis: true }, chat: () => ({ response: "[Fakt] Verlauf beschrieben. Was fehlt: nichts Wesentliches." }) });
  await history(page);
  await page.evaluate(async () => {
    const add = (o) => S.memory.push({ id: uid(), status: "confirmed", active: true, private: false, createdAt: 1, text: "", ...o });
    add({ cat: "Kennzahl", title: "2024 kamen im Schnitt 25 Personen pro Meetup (Testwert)", date: "2024-12-31" });
    add({ cat: "Finanzen", title: "Vertraulicher Testumsatz 1234", date: "2025-12-31", private: true });
    await save();
  });
  const t = await page.evaluate(() => kiKennzahlen().map((b) => b.t).join("\n"));
  expect(t).toContain("Registrierungen der früheren Plattform (historisch): kein aktueller Wert – nur frühere Stände (historisch, eigene Eingabe): 30.6.2025 180 (früherer Stand) → 31.12.2025 340 (früherer Stand)");
  expect(t).not.toMatch(/KEINE DATEN[^\n]*früheren Plattform/);
  expect(t).toMatch(/Neue Registrierungen pro Woche: 9 [^\n]*Verlauf: 10\.11\.2025 4 → 12\.1\.2026 6 → 9\.2\.2026 7 → 9\.3\.2026 9/);
  await page.click('button[data-a="chatNew"]');
  await ask(page, "Wie haben sich die Registrierungen seit Beginn entwickelt?");
  expect(await page.evaluate(() => answerMode("Wie haben sich die Registrierungen seit Beginn entwickelt?"))).toBe("analyse");
  const last = calls.inputs[0].messages.at(-1).content;
  expect(last).toContain("Verlauf: 10.11.2025 4");
  expect(last).toContain("nur frühere Stände");
  expect(last).toContain("### zahlen_aus_dem_gedaechtnis");
  expect(last).toContain("2024 kamen im Schnitt 25 Personen pro Meetup");
  expect(last).not.toContain("Vertraulicher Testumsatz");
  expect(calls.inputs[0].messages[0].content).toContain("Entwicklung über den ganzen verfügbaren Verlauf (auch historische Werte und frühere Stände)");
  // der lokale Assistent zeigt historische Werte weiterhin nicht als aktuellen Wert
  expect(await page.evaluate(() => cur(S.metrics.find((m) => m.key === "reg_hist")))).toBeNull();
});

test("Mehrteilige Fragen: Teilfragen werden genannt; fehlt eine in der Antwort → ein Nachfass; vollständige Fassung übernommen", async ({ page }) => {
  const TEIL = "[Fakt] Das nächste Meetup ist am 14.3. im Café. Was fehlt: nichts Wesentliches.";
  const VOLL = "1) [Fakt] Das nächste Meetup ist am 14.3. im Café. 2) [Empfehlung] Für die Einladungen eine Instagram-Story am Vortag (0 €, 1 Stunde). Was fehlt: nichts Wesentliches.";
  const { calls } = await setupVoice(page, { chat: (n) => (n === 1 ? { response: TEIL } : { response: VOLL }) });
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Wann ist das nächste Meetup? Und wie sollten wir die Einladungen verschicken?");
  expect(calls.inputs[0].messages.at(-1).content).toContain("Die Nachricht enthält 2 Teilfragen – beantworte jede einzeln unter eigener Nummer: 1) Wann ist das nächste Meetup? 2) Und wie sollten wir die Einladungen verschicken?");
  expect(calls.chat).toBe(2);
  expect(calls.inputs[1].messages.at(-1).content).toContain("Du hast nicht alle Teilfragen beantwortet. Es fehlt: „Und wie sollten wir die Einladungen verschicken?“");
  expect(m.text).toContain("2) [Empfehlung]");
  // Aufzählung als Teilfragen; einzelne Frage → keine Teilfragen
  expect(await page.evaluate(() => splitParts("Bitte prüfe:\n1. Wie viele Anmeldungen haben wir\n2. Welche Aufgaben sind überfällig"))).toEqual(["Wie viele Anmeldungen haben wir", "Welche Aufgaben sind überfällig"]);
  expect(await page.evaluate(() => splitParts("Wie läuft es mit den Anmeldungen?"))).toEqual([]);
});

test("Fehlende Informationen: Lücke der Datenlage, die die Frage betrifft, muss unter „Was fehlt“ stehen; „Was fehlt“ löst keinen falschen Nachfass aus", async ({ page }) => {
  const { calls } = await setupVoice(page, {
    freigaben: { kennzahlen: true },
    chat: (n) => (n === 1 ? { response: "[Fakt] Die Absagen entwickeln sich gut, wir liegen im Plan." } : { response: "[Annahme] Zur Entwicklung der Absagen kann ich nichts Belastbares sagen. Was fehlt: Absagen und Nichterscheinen – keine Daten." }),
  });
  await page.evaluate(async () => ((S.metrics.find((m) => m.key === "noshow").entries = []), await save()));
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Wie entwickeln sich unsere Absagen?");
  expect(calls.chat).toBe(2);
  expect(calls.inputs[1].messages.at(-1).content).toMatch(/Nenne am Ende unter „Was fehlt:“ ausdrücklich, welche Daten fehlen: [^.]*Absagen und Nichterscheinen/);
  expect(m.text).toContain("Was fehlt: Absagen und Nichterscheinen");
  // Profil vorhanden + „Was fehlt“-Abschnitt mit „keine Daten“ → kein Nachfass „du schreibst, dass Informationen fehlen“
  const { calls: c2 } = await setupVoice(page, { freigaben: {}, chat: () => ({ response: GOOD.replace("weil sie kostenlos ist", "weil sie für Berufseinsteiger und unser kleines Budget passt").replace("nichts Wesentliches", "Mir fehlen die Daten zur Auslastung früherer Meetups (keine Daten).") }) });
  await page.evaluate(async () => (profileSave("Zielgruppe: Berufseinsteiger (Testangabe).\nRahmen: allein, kleines Budget.", true), await save()));
  await page.click('button[data-a="chatNew"]');
  await ask(page, "Was können wir gegen Absagen tun?");
  expect(c2.chat).toBe(1);
});

test("Wiederholung über Chats hinweg: frühere Empfehlungen gehen als Hinweis mit; gleiche Empfehlung erneut → Nachfass; Allgemeinplätze → Nachfass", async ({ page }) => {
  const REC = "[Empfehlung] Option A: Instagram-Story am Vortag als Erinnerung (0 €, 1 Stunde). Option B: Warteliste in der App (0 €, 3 Stunden). Ich empfehle A, weil sie sofort umsetzbar ist. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen. Was fehlt: nichts Wesentliches.";
  const NEU = "[Empfehlung] Option A: Ein Patensystem, bei dem Stammgäste Neue begrüßen (0 €, 2 Stunden). Option B: Themenabende mit ChatGPT Plus vorbereiten (0 €, 3 Stunden). Ich empfehle A, weil sie auf der Story-Erinnerung aufbaut. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen. Was fehlt: nichts Wesentliches.";
  const { calls } = await setupVoice(page, { chat: (n) => (n <= 2 ? { response: REC } : { response: NEU }) });
  await page.click('button[data-a="chatNew"]');
  await ask(page, "Was empfiehlst du gegen Absagen?");
  await page.click('button[data-a="chatBack"]');
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Welche Maßnahme empfiehlst du, damit mehr Leute wiederkommen?");
  const sys = calls.inputs[1].messages[0].content;
  expect(sys).toContain("Früher in anderen Chats bereits empfohlen");
  expect(sys).toContain("Instagram-Story am Vortag als Erinnerung");
  expect(calls.inputs[2].messages.at(-1).content).toContain("wiederholt weitgehend");
  expect(m.text).toContain("Patensystem");
  // Allgemeinplätze (auch ohne Profil)
  const ALLG = "[Empfehlung] Option A: Social Media stärker nutzen (0 €, 2 Stunden). Option B: Sichtbarkeit erhöhen und Kooperationen eingehen (0 €, 4 Stunden). Ich empfehle A, weil es günstig ist. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen. Was fehlt: nichts Wesentliches.";
  const { calls: c2 } = await setupVoice(page, { chat: (n) => (n === 1 ? { response: ALLG } : { response: NEU }) });
  await page.click('button[data-a="chatNew"]');
  await ask(page, "Welche Strategie empfiehlst du für mehr Bekanntheit?");
  expect(c2.inputs[1].messages.at(-1).content).toMatch(/Zu allgemein: „social media stärker nutzen“, „sichtbarkeit erhöhen“/);
});

test("Kosten: Beträge ohne Rechnung → Nachfass; kostenlos zuerst mit vorhandenen Mitteln (App, Instagram, Webseite, ChatGPT Plus, Claude Pro)", async ({ page }) => {
  const TEUER = "[Empfehlung] Option A: Werbung auf Instagram für 500 € schalten (5 Stunden). Option B: App und Webseite für 1.000 € überarbeiten lassen (10 Stunden). Ich empfehle A, weil es Reichweite bringt. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen. Was fehlt: nichts Wesentliches.";
  const { calls } = await setupVoice(page, { chat: (n) => (n === 1 ? { response: TEUER } : { response: GOOD }) });
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Was empfiehlst du, um mehr Mitglieder zu gewinnen?");
  const sys = calls.inputs[0].messages[0].content;
  expect(sys).toContain("die erste Option kostenlos mit vorhandenen Mitteln");
  expect(sys).toContain("Kosten nie pauschal: Jeder Betrag braucht eine nachvollziehbare Rechnung");
  expect(sys).toContain("die bestehenden Abos ChatGPT Plus und Claude Pro");
  const why = calls.inputs[1].messages.at(-1).content;
  expect(why).toMatch(/Kosten ohne nachvollziehbare Rechnung: „[^“]*Werbung auf Instagram für 500 € schalten/);
  expect(why).toContain("1.000 €");
  expect(why).toContain("mindestens eine kostenlose Option mit vorhandenen Mitteln");
  expect(m.text).toContain("0 €, 1 Stunde");
  // mit Rechnung kein Mangel
  expect(await page.evaluate(() => costFlaws("Option B: Anzeige 7 Tage × 5 € = 35 € (Annahme)."))).toEqual([]);
  expect(await page.evaluate(() => costFlaws("Option B: Anzeige für 35 € pro Woche."))).toEqual([]);
  expect(await page.evaluate(() => costFlaws("Option B: Werbung für 300 Euro."))).toHaveLength(1);
});

test("Kennzeichnung: Empfehlungen und Schätzungen mit „[Fakt]“ werden korrigiert; belegte Fakten bleiben", async ({ page }) => {
  await setupVoice(page, {
    freigaben: { kennzahlen: true },
    chat: () => ({ response: "[Fakt] Neue Registrierungen: 9 pro Woche (eigene Eingabe, Stand 8.1.2026). [Fakt] Ihr solltet die Erinnerung am Vortag verschicken. [Fakt] Das dürfte die Absagen deutlich senken. Was fehlt: nichts Wesentliches." }),
  });
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Wie entwickeln sich die Registrierungen?");
  expect(m.text).toContain("[Fakt] Neue Registrierungen: 9 pro Woche");
  expect(m.text).toContain("[Empfehlung] Ihr solltet die Erinnerung");
  expect(m.text).toContain("[Annahme] Das dürfte die Absagen");
});

test("Arbeitsaufträge an ChatGPT/Claude nutzen dieselbe Grundlage: freigegebenes Profil, Verlauf, Erfahrungen aus Maßnahmen, Qualitätsregeln", async ({ page }) => {
  await setupVoice(page, { ki: false });
  await history(page);
  await page.evaluate(async () => {
    profileSave("Angebot: Donnerstags-Kleingruppentreffen (Testangabe).\nRahmen: allein, kleines Budget.", true);
    const t = { id: "msr2", title: "Erinnerung am Vortag verschicken", prio: "mittel", area: "Meetup", due: "", done: true, measure: { checkAt: "2026-03-05", outcome: "nicht-wirksam" } };
    touch(t);
    S.tasks.push(t);
    await save();
  });
  const p = await page.evaluate(() => ((ai = { k: "strat", extra: "", compact: false, tasks: true, priv: false, cats: [...TC.strat] }), buildPrompt()));
  expect(p).toContain("UNTERNEHMENSPROFIL (von mir geprüft und freigegeben)\nAngebot: Donnerstags-Kleingruppentreffen");
  expect(p).toContain("ERFAHRUNGEN AUS MASSNAHMEN");
  expect(p).toContain("Erinnerung am Vortag verschicken: hat NICHT gewirkt");
  expect(p).toContain("Registrierungen der früheren Plattform (historisch): kein aktueller Wert – nur frühere Stände");
  expect(p).toContain("Verlauf: 10.11.2025 4");
  expect(p).toContain("Kosten nie pauschal");
  expect(p).toContain("ChatGPT Plus und Claude Pro");
  // kompakte Fassung für die lokale KI bleibt kurz (ohne Profil und Regeln)
  const k = await page.evaluate(() => ((ai = { k: "strat", extra: "", compact: true, tasks: true, priv: false, cats: [...TC.strat] }), buildPrompt()));
  expect(k).not.toContain("UNTERNEHMENSPROFIL");
  expect(k.length).toBeLessThan(p.length);
});

test("Systemnachricht: Profil bleibt vollständig, Qualitätsregeln und Erinnerungen werden bei Platzmangel gekürzt – nie über der Worker-Grenze", async ({ page }) => {
  const { calls } = await setupVoice(page, { freigaben: { gedaechtnis: true }, chat: () => ({ response: GOOD }) });
  await page.evaluate(async () => {
    profileSave(("Zielgruppe und Angebot ausführlich beschrieben, künstlicher Testtext. ").repeat(40).slice(0, 2440) + " ENDE-DES-PROFILS", true);
    for (let i = 0; i < 12; i++) S.memory.push({ id: uid(), cat: "Entscheidung", art: "entscheidung", title: "Testentscheidung Absagen Nummer " + i + " mit langer Begründung zum Meetup", text: "x".repeat(150), status: "confirmed", active: true, private: false, date: "2026-03-01", createdAt: i });
    await save();
  });
  await page.click('button[data-a="chatNew"]');
  for (const [via, q] of [["text", "Welche Strategie empfiehlst du gegen Absagen beim Meetup?"], ["voice", "Und welche Strategie empfiehlst du gegen Absagen bei kurzfristigen Terminen?"]]) {
    const n = calls.inputs.length;
    await page.evaluate(async ([via, q]) => chatSend(q, via), [via, q]);
    await expect.poll(() => calls.inputs.length).toBeGreaterThan(n);
    const sys = calls.inputs[n].messages[0].content;
    expect(sys.length).toBeLessThanOrEqual(7600);
    expect(sys).toContain("ENDE-DES-PROFILS");
    expect(sys).toMatch(/Kostenlos zuerst|kostenlos zuerst/);
  }
});

test("Befund → „Lösung mit KI“: nur auf Tippen, nur mit Freigabe „Kennzahlen und Befunde“, neuer Chat mit Beratungsfrage", async ({ page }) => {
  const { calls } = await setupVoice(page, { freigaben: { kennzahlen: true }, chat: () => ({ response: GOOD }) });
  await page.click('nav button[data-id="home"]');
  const btn = page.locator('button[data-a="chatBefund"]').first();
  await expect(btn).toBeVisible();
  expect(calls.chat).toBe(0); // nichts automatisch
  const fid = await btn.getAttribute("data-id");
  const title = await page.evaluate((id) => findings().find((f) => f.id === id).title, fid);
  await btn.click();
  await expect.poll(() => calls.chat).toBeGreaterThanOrEqual(1); // ggf. plus ein Nachfass der Qualitätsprüfung
  await expect(page.locator(".ctitle")).toContainText("Befund:");
  const q = calls.inputs[0].messages.at(-1).content;
  expect(q).toContain("Befund der App: „" + title + "“");
  expect(await page.evaluate((q) => answerMode(q), q.split("\n")[0])).toBe("beratung");
  // ohne Freigabe: Hinweis, kein Aufruf
  const { calls: c2 } = await setupVoice(page, { freigaben: {}, chat: () => ({ response: GOOD }) });
  await page.click('nav button[data-id="home"]');
  await page.locator('button[data-a="chatBefund"]').first().click();
  await expect(page.locator("#toast")).toContainText("freigeben");
  expect(c2.chat).toBe(0);
});
