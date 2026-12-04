// Antwortqualität II (ab 2.21): Finanz- und Entscheidungsfragen.
// - Was erhält das Modell? Finanzlage nur als Summen (nie Buchungstexte), nur mit eigener Freigabe „Finanzen“; bei
//   Entscheidungen zusätzlich aktuelles Ziel und frühere Entscheidungen (nichts Vertrauliches).
// - Erkennt die App erfundene Beträge, fehlende konkrete Beträge und Antworten ohne klare Empfehlung und lässt sie einmal
//   gezielt überarbeiten? Gute Antworten ohne zweiten Aufruf.
// - Lokaler Assistent beantwortet Finanzfragen ohne Modell.
// Künstliche Daten; Modell ist eine Attrappe (Logik des echten KI-Workers).
import { test, expect } from "@playwright/test";
import { setupVoice } from "./voice-fakes.mjs";
import { v2State } from "./fixtures.mjs";

const T0 = Date.UTC(2026, 2, 1);
const r = (o) => ({ plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
function state() {
  const s = v2State();
  s.memory.push(
    { id: "g1", cat: "Ziele", title: "Zwei Sponsoren gewinnen bis April 2026", text: "Für die Finanzierung der Frühjahrs-Meetups", status: "confirmed", date: "2026-03-01", reason: "", result: "", private: false, active: true, createdAt: T0, updatedAt: T0 },
    { id: "e1", cat: "Entscheidung", title: "Keine bezahlte Werbung bis Sommer", text: "", status: "confirmed", date: "2026-02-10", reason: "Budget schonen", result: "", private: false, active: true, createdAt: T0, updatedAt: T0 },
    { id: "e2", cat: "Entscheidung", title: "Geheime Verhandlung mit Investor Müller", text: "vertraulich", status: "confirmed", date: "2026-02-20", reason: "", result: "", private: true, active: true, createdAt: T0, updatedAt: T0 },
  );
  s.fin = [
    r({ id: "f1", art: "stand", betrag: 2500, datum: "2026-02-28", kat: "Geschäftskonto" }),
    r({ id: "f2", art: "ausgabe", betrag: 60, datum: "2026-01-05", kat: "Software und IT", rhythmus: "monat", text: "Lizenz Kundennr 12345678 Herr Beispiel" }),
    r({ id: "f3", art: "ausgabe", betrag: 400, datum: "2026-02-20", kat: "Location und Raummiete", text: "Café Sonnenschein" }),
    r({ id: "f4", art: "einnahme", betrag: 300, datum: "2026-02-21", kat: "Meetup-Tickets" }),
  ];
  return s;
}
const FREI = { aufgaben: true, kennzahlen: true, gedaechtnis: true, finanzen: true };
const lastUser = (input) => input.messages.at(-1).content;

test("Finanzfrage: Datenlage mit Summen zuerst, keine Buchungstexte; ohne Freigabe nur Hinweis, keine Beträge", async ({ page }) => {
  await setupVoice(page, { state: state(), freigaben: FREI });
  await page.clock.setFixedTime(new Date("2026-03-02T10:00:00"));
  const q = "Wie steht es um unsere Finanzen und reicht das Geld bis zum Sommer?";
  const t = await page.evaluate(async (q) => (await kiDatenlage(await kiCfg(), answerMode(q), q, userIntent(q))).text, q);
  expect(t.startsWith("### finanzen\n")).toBe(true);
  expect(t).toContain("Laufende Kosten: 60,00 € je Monat");
  expect(t).toMatch(/Kontostand \(geschätzt.*2\.500,00 €/);
  expect(t).toContain("Prognose (Einschätzung)");
  for (const geheim of ["Sonnenschein", "Beispiel", "12345678", "Müller"]) expect(t).not.toContain(geheim);
  const ohne = await page.evaluate(async (q) => {
    const c = await kiCfg();
    c.freigaben.finanzen = false;
    return (await kiDatenlage(c, answerMode(q), q, userIntent(q))).text;
  }, q);
  expect(ohne).toContain("Finanzdaten sind für die KI nicht freigegeben");
  expect(ohne).not.toMatch(/\d+,\d\d €/);
});

test("Entscheidungsfrage: aktuelles Ziel, frühere Entscheidungen (ohne Vertrauliches) und Finanzen; klare Empfehlung verlangt", async ({ page }) => {
  await setupVoice(page, { state: state(), freigaben: FREI });
  const q = "Sollen wir Instagram-Werbung für 200 € schalten oder lieber Flyer drucken?";
  const dl = await page.evaluate(async (q) => kiDatenlage(await kiCfg(), answerMode(q), q, userIntent(q)), q);
  expect(dl.focus).toMatchObject({ entscheidung: true });
  expect(dl.text).toContain("### entscheidungen\n");
  expect(dl.text).toContain("Keine bezahlte Werbung bis Sommer – Grund: Budget schonen");
  expect(dl.text).toContain("WICHTIGSTES AKTUELLES (OPERATIVES) ZIEL: Zwei Sponsoren gewinnen bis April 2026");
  expect(dl.text).toContain("### finanzen\n");
  expect(dl.text).not.toContain("Investor");
  const f = await page.evaluate(
    ([dl]) => ({
      unklar: focusFlaws("Werbung hat Vorteile wie Reichweite, Flyer sind dagegen greifbar. Beides hat Vor- und Nachteile.", dl.focus, dl.text),
      klar: focusFlaws("Ich empfehle die Flyer: Ihr habt entschieden, bis Sommer keine bezahlte Werbung zu schalten, und das Ziel sind Sponsoren – Flyer bei Partnern helfen dabei mehr.", dl.focus, dl.text),
    }),
    [dl],
  );
  expect(f.unklar.join(" ")).toContain("Gib eine klare Empfehlung");
  expect(f.klar).toEqual([]);
});

test("Erfundene oder fehlende Beträge werden erkannt; Rechnungen mit Beträgen aus der Datenlage sind erlaubt", async ({ page }) => {
  await setupVoice(page, { state: state(), freigaben: FREI });
  await page.clock.setFixedTime(new Date("2026-03-02T10:00:00"));
  const r = await page.evaluate(async () => {
    const q = "Wie hoch sind unsere laufenden Kosten?";
    const dl = await kiDatenlage(await kiCfg(), answerMode(q), q, userIntent(q));
    const c = await kiCfg();
    c.freigaben.finanzen = false;
    const leer = await kiDatenlage(c, answerMode(q), q, userIntent(q));
    return {
      gut: focusFlaws("Eure laufenden Kosten liegen bei 60,00 € im Monat (Software). Der Kontostand beträgt geschätzt 2.500,00 €.", dl.focus, dl.text),
      allgemein: focusFlaws("Die laufenden Kosten sind überschaubar, achte aber auf größere Posten.", dl.focus, dl.text),
      erfunden: focusFlaws("Eure laufenden Kosten liegen bei etwa 850 € im Monat, dazu kommen 1.200 € Miete.", dl.focus, dl.text),
      rechnung: focusFlaws("60,00 € im Monat ergibt 720 € im Jahr.", dl.focus, dl.text),
      ohneDaten: focusFlaws("Ihr gebt etwa 300 € im Monat aus.", leer.focus, leer.text),
      betraege: euroAmounts("1.234,56 € und 49,90 EUR sowie 5 Euro"),
    };
  });
  expect(r.gut).toEqual([]);
  expect(r.allgemein.join(" ")).toContain("Nenne die konkreten Beträge aus der Datenlage");
  expect(r.erfunden.join(" ")).toMatch(/Nenne die konkreten Beträge|stehen nicht in der Datenlage/);
  expect(r.rechnung).toEqual([]);
  expect(r.ohneDaten.join(" ")).toContain("keine Finanzbeträge");
  expect(r.betraege).toEqual([1234.56, 49.9, 5]);
});

test("Allgemeine Finanzantwort wird einmal gezielt überarbeitet; gute Antwort ohne zweiten Aufruf", async ({ page }) => {
  const VAGE = "Eure Finanzen sehen solide aus. Achte darauf, die Kosten im Blick zu behalten.";
  const GUT = "Kontostand geschätzt 2.500,00 €, laufende Kosten 60,00 € je Monat. Laut Prognose (Einschätzung) reicht das Geld bis zum Sommer.";
  const { calls } = await setupVoice(page, { state: state(), freigaben: FREI, chat: (n) => ({ response: n === 1 ? VAGE : n === 2 ? GUT : "Die laufenden Kosten betragen 60,00 € im Monat, vor allem für Software." }) }); // dritte Antwort neu formuliert (sonst greift zu Recht die Wiederholungsprüfung)
  await page.clock.setFixedTime(new Date("2026-03-02T10:00:00"));
  await page.evaluate(() => chatSend("Wie steht es um unsere Finanzen?", "text"));
  await expect.poll(() => calls.chat).toBe(2);
  expect(lastUser(calls.inputs[0])).toContain("SCHWERPUNKT FINANZEN");
  expect(lastUser(calls.inputs[1])).toContain("Nenne die konkreten Beträge aus der Datenlage");
  await expect.poll(() => page.evaluate(() => S.chatMsgs.at(-1).text)).toContain("2.500,00 €");
  const all = JSON.stringify(calls.inputs);
  for (const geheim of ["Sonnenschein", "12345678", "Müller", "Investor"]) expect(all).not.toContain(geheim);
  const n = calls.chat;
  await page.evaluate(() => chatSend("Und die laufenden Kosten?", "text"));
  await expect.poll(() => calls.chat).toBeGreaterThan(n);
  await page.waitForTimeout(300);
  expect(calls.chat).toBe(n + 1);
});

test("Kostenregel: belegte Beträge aus der Finanz-Datenlage brauchen keine Rechnung, erfundene weiterhin", async ({ page }) => {
  const BELEGT = "Die laufenden Kosten betragen 60,00 € im Monat, vor allem für Software. Der Kontostand liegt geschätzt bei 2.500,00 €.";
  const ERFUNDEN = "Die laufenden Kosten betragen 60,00 € im Monat. Zusätzlich solltet ihr Werbung für 300 Euro schalten.";
  const { calls } = await setupVoice(page, { state: state(), freigaben: FREI, chat: (n) => ({ response: n === 1 ? BELEGT : n === 2 ? ERFUNDEN : "Laufende Kosten 60,00 € je Monat; zusätzliche Werbung: Kosten unbekannt – Angebot einholen." }) });
  await page.clock.setFixedTime(new Date("2026-03-02T10:00:00"));
  await page.evaluate(() => chatSend("Wie hoch sind unsere laufenden Kosten?", "text"));
  await expect.poll(() => calls.chat).toBe(1);
  await page.waitForTimeout(300);
  expect(calls.chat).toBe(1);
  await page.evaluate(() => chatSend("Was sollten wir als Nächstes bei den Ausgaben tun?", "text"));
  await expect.poll(() => calls.chat).toBe(3);
  expect(lastUser(calls.inputs[2])).toContain("Kosten ohne nachvollziehbare Rechnung");
  expect(lastUser(calls.inputs[2])).toContain("300 Euro");
  expect(lastUser(calls.inputs[2])).not.toContain("60,00 € im Monat");
});

test("Lokaler Assistent (ohne Modell): Finanzfrage mit Summen aus dem Gerät, ohne Daten ehrlicher Hinweis", async ({ page }) => {
  await setupVoice(page, { state: state(), freigaben: {} });
  await page.clock.setFixedTime(new Date("2026-03-02T10:00:00"));
  const r = await page.evaluate(async () => {
    const a = await localAnswer({ topic: null }, "Wie ist unsere Liquidität?");
    S.fin = [];
    const b = await localAnswer({ topic: null }, "Wie ist unsere Liquidität?");
    return { a: a.blocks.map((x) => x.t).join("\n"), b: b.blocks.map((x) => x.t).join("\n") };
  });
  expect(r.a).toContain("Laufende Kosten: 60,00 €");
  expect(r.b).toContain("Keine Finanzdaten eingetragen");
});

test("Erkennung der Schwerpunkte: Finanz- und Entscheidungsfragen, keine Fehlalarme", async ({ page }) => {
  await setupVoice(page, { state: state(), freigaben: FREI });
  const r = await page.evaluate(() =>
    ["Können wir uns ein zweites Meetup im Monat leisten?", "Wie hoch ist unser Kontostand?", "Wer ist unsere Zielgruppe?", "Soll ich den Raum im Café buchen oder lieber im Park?", "Lohnt sich ein Stand auf dem Stadtfest?", "Welche Aufgaben stehen an?"].map((q) => {
      const f = kiFocus(q);
      return [f.finanzen, f.entscheidung];
    }),
  );
  expect(r).toEqual([
    [true, false],
    [true, false],
    [false, false],
    [false, true],
    [false, true],
    [false, false],
  ]);
});

test("Kundenantwort im Chat (ab 2.28.1): ungedeckte Zusagen werden überarbeitet und sonst sichtbar markiert; vorgegebene bleiben", async ({ page }) => {
  const MIT = "Hier ein Vorschlag:\n\nHallo Frau Beispiel,\nvielen Dank für Ihre Nachricht. Selbstverständlich erstatten wir Ihnen den vollen Betrag und schenken Ihnen einen Gutschein für das nächste Meetup.\nViele Grüße\nVivalink";
  const OHNE = "Hier ein Vorschlag:\n\nHallo Frau Beispiel,\nvielen Dank für Ihre Nachricht. Wir prüfen Ihr Anliegen und melden uns bis [Entscheidung: Frist] bei Ihnen.\nViele Grüße\nVivalink";
  // 1) Überarbeitung gelingt: Zusage verschwindet, kein Warnhinweis
  let { calls } = await setupVoice(page, { state: state(), freigaben: FREI, chat: (n) => ({ response: n === 1 ? MIT : OHNE }) });
  await page.evaluate(() => chatSend("Formuliere eine Antwort an eine Teilnehmerin, die das Meetup verpasst hat.", "text"));
  await expect.poll(() => calls.chat).toBe(2);
  expect(lastUser(calls.inputs[1])).toContain("Zusagen, die ich nicht vorgegeben habe");
  expect(lastUser(calls.inputs[1])).toMatch(/erstatten.*gutschein/);
  await expect.poll(() => page.evaluate(() => S.chatMsgs.at(-1).text)).toContain("[Entscheidung: Frist]");
  expect(await page.evaluate(() => S.chatMsgs.at(-1).text)).not.toContain("Vor dem Senden prüfen");
  // 2) Überarbeitung bringt nichts: erste Antwort bleibt, Zusage wird sichtbar markiert
  ({ calls } = await setupVoice(page, { state: state(), freigaben: FREI, chat: () => ({ response: MIT }) }));
  await page.evaluate(() => chatSend("Formuliere eine Antwort an eine Teilnehmerin, die das Meetup verpasst hat.", "text"));
  await expect.poll(() => page.evaluate(() => (S.chatMsgs.at(-1) || {}).text || "")).toContain("Vor dem Senden prüfen");
  expect(await page.evaluate(() => S.chatMsgs.at(-1).text)).toContain("„erstatten“, „gutschein“");
  // 3) vom Gründer vorgegebene Zusage: keine Überarbeitung, kein Hinweis
  // („erstatten“ in der eigenen Nachricht greift bereits die Zahlungssperre – gewollt streng, daher hier Gutschein und kostenlos)
  const VORGABE = "Hallo Frau Beispiel,\nals Entschuldigung erhalten Sie einen Gutschein und dürfen kostenlos am nächsten Meetup teilnehmen.\nViele Grüße\nVivalink";
  ({ calls } = await setupVoice(page, { state: state(), freigaben: FREI, chat: () => ({ response: VORGABE }) }));
  await page.evaluate(() => chatSend("Formuliere eine Antwort an die Teilnehmerin: Sie bekommt einen Gutschein und darf kostenlos zum nächsten Meetup.", "text"));
  await expect.poll(() => calls.chat).toBe(1);
  await page.waitForTimeout(300);
  expect(calls.chat).toBe(1);
  expect(await page.evaluate(() => S.chatMsgs.at(-1).text)).not.toContain("Vor dem Senden prüfen");
  // keine Fehlalarme: normale Beratung mit „kostenlos“ ist keine Kundenantwort
  expect(await page.evaluate(() => kundenZusagen("Nutzt zuerst kostenlose Mittel: Instagram-Story und Newsletter.", "Wie werben wir?"))).toEqual([]);
  // E-Mail-Entwurf und Chat nutzen dieselbe Liste
  expect(await page.evaluate(() => MAIL_ZUSAGE === ZUSAGE_RE)).toBe(true);
});
