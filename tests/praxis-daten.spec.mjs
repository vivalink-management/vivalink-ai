// Praxistest 2.13 (Gründer): KI behauptete „keine Registrierungen/Nutzer/Zahlungen“, „Zielgruppe/Technik unbekannt“,
// Empfehlungen zu allgemein. Ursachen und Behebung (2.13.1), nur künstliche Daten, KI-Gegenstelle mit Attrappe:
//  - Kennzahlen für die KI mit Zeitraum, Quelle, Stand/Aktualität, Prüfstatus; fehlende Werte nie als 0; echte Null erklärt;
//    ungeprüfte Werte, Testdaten und Widersprüche ausdrücklich
//  - Datenlage der freigegebenen Bereiche wird Beratungs-/Analysefragen beigefügt
//  - Profil gilt als Datenquelle; „fehlt“ trotz vorhandener Angaben → Nachfass; Beratung ohne Profilbezug → Nachfass
//  - Systemnachricht bleibt unter der Grenze des Workers (vorher: lange Chats + Profil → Ablehnung möglich)
import { test, expect } from "@playwright/test";
import { setupVoice, msgCount } from "./voice-fakes.mjs";

const TODAY = "2026-03-10"; // festes Testdatum (setupVoice)
const ask = async (page, q) => {
  const n = await msgCount(page);
  await page.fill("#chatIn", q);
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => msgCount(page)).toBe(n + 2);
  return page.evaluate(() => S.chatMsgs.at(-1));
};
/* Zustand wie beim Gründer nach der Umstellung: Verwaltung gekoppelt, geprüfte Geschäftskennzahlen (v2), echte Nullen,
   fehlende Zahlungen; ein Wert nur aus der alten Schnittstelle (v1, ungeprüft) */
async function founderLike(page) {
  await page.evaluate(async (TODAY) => {
    const m = (k) => S.metrics.find((x) => x.key === k);
    for (const x of S.metrics) x.entries = x.entries.filter((e) => !isVw(e));
    m("payments").entries = [];
    addVal(m("reg_total").id, { date: TODAY, value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
    addVal(m("active_users").id, { date: TODAY, value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
    addVal(m("invites").id, { date: TODAY, value: 3, status: "confirmed", src: "verwaltung", real: true }); // alte Schnittstelle: ungeprüft
    addVal(m("signups").id, { date: "2026-03-08", value: 5, status: "confirmed", src: "verwaltung-v2", real: true });
    addVal(m("signups").id, { date: "2026-03-09", value: 8, status: "confirmed", src: "manual" }); // Widerspruch
    await kvPut("kpi-config", { token: "d".repeat(64), since: 1, last: Date.now() - 3 * 36e5, fails: 0, lastError: null, format: 2, v2: { at: Date.now(), date: TODAY, incomplete: false, missing: [], current: { registrierungen_gesamt: { value: 0, status: "ok", date: TODAY }, annahmequote_30_tage: { value: null, status: "nicht_verfuegbar", date: TODAY } }, quality: { konten_echt: 0, konten_pruefen: 0, konten_test: 4, zahlungen_ohne_modus: 0, einladungen_zusammengefuehrt: 0 } }, meta: { excludesTestAccounts: true, excludesDemoMeetups: true, testData: { accounts: 4, bookings: 3, invitations: 2, payments: 27, refunds: 0 } } });
    await save();
  }, TODAY);
  await page.reload();
  await page.waitForFunction(() => typeof KPI_STATE !== "undefined" && KPI_STATE && KPI_STATE.meta);
  await page.click('nav button[data-id="ai"]');
}

test("Kennzahlen für die KI: echte Null erklärt, fehlende Werte nie als 0, Zeitraum/Quelle/Stand/Aktualität, ungeprüft, veraltet, Widerspruch, Testdaten getrennt", async ({ page }) => {
  await setupVoice(page, { ki: false });
  await founderLike(page);
  const t = await page.evaluate(() => kiKennzahlen().map((b) => "[" + b.k + "] " + b.t).join("\n"));
  expect(t).toMatch(/Gesamtzahl der Registrierungen: 0 – echte Null laut Verwaltung \(kein fehlender Wert\) · Zeitraum: Bestand seit Zählbeginn 30\.11\.2026 in der NEUEN App \(geprüft, ohne Test-, Review- und Admin-Konten\) – nicht die historischen Registrierungen der früheren Plattform und keine früheren Forms-Anmeldungen · Quelle: Verwaltung \(geprüfte Geschäftskennzahlen v2: ohne Test-, Review- und Admin-Konten, nur Live-Zahlungen\) · Stand 10\.3\.2026 \(heute\) · geprüft/);
  // nicht verfügbare Werte ausdrücklich, nie 0; Steuerhinweis immer
  expect(t).toContain("Nicht verfügbar (nicht 0, nicht geschätzt): Annahmequote (30 Tage, %) (noch keine Einladungen im Zeitraum)");
  expect(t).toContain("KEIN steuerlicher Nettoumsatz");
  expect(t).toMatch(/Aktive Nutzer \(30 Tage\): 0 – echte Null .* Zeitraum: in den 30 Tagen bis zum Stand aktiv/);
  expect(t).toMatch(/KEINE DATEN \(nicht als 0 werten – Wert unbekannt\): [^\n]*Zahlungen/);
  expect(t).toMatch(/Nur ungeprüfte Werte vorhanden[^\n]*Versendete Einladungen/);
  expect(t).toMatch(/WIDERSPRUCH bei Anmeldungen pro Meetup: Verwaltung 5 \(Stand 8\.3\.2026\) gegenüber eigener Eingabe 8 \(Stand 9\.3\.2026\)/);
  expect(t).toMatch(/\[annahme\] Neue Registrierungen pro Woche: 9 .*VERALTET – vor \d+ Tagen/); // alte eigene Eingabe
  expect(t).toMatch(/\[test\] Testdaten \(getrennt, NICHT in den Kennzahlen\): 4 Testkonten/);
  expect(t).toContain("Laut Verwaltung gibt es bisher keine echten Registrierungen außerhalb der 4 gekennzeichneten Testkonten");
  expect(t).toMatch(/Verwaltung: zuletzt erfolgreich abgerufen \d\d\.\d\d\.\d{4}/);
  // lokaler Assistent unverändert (keine neuen Felder in seiner Anzeige)
  expect(await page.evaluate(() => TOOLS.kennzahlen.run().map((b) => b.t).join("\n"))).not.toContain("Zeitraum:");
});

test("Datenlage wird Beratungsfragen beigefügt – nur freigegebene Bereiche; Kurz-/Gesprächsfragen ohne Datenbezug nicht", async ({ page }) => {
  const { calls } = await setupVoice(page, { freigaben: { kennzahlen: true, meetup: true }, chat: () => ({ response: "[Empfehlung] Option A … Option B … weil … Erster Schritt diese Woche … Erfolg messen nach 4 Wochen." }) });
  await founderLike(page);
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Was sollten wir tun, um mehr Anmeldungen zu bekommen?");
  const last = calls.inputs[0].messages.at(-1).content;
  expect(last).toContain("DATENLAGE (automatisch aus der App beigefügt");
  expect(last).toContain("### kennzahlen");
  expect(last).toContain("KEINE DATEN (nicht als 0 werten");
  expect(last).toContain("### meetup");
  expect(last).not.toContain("### aufgaben"); // nicht freigegeben
  expect(last).not.toContain("### instagram");
  expect(calls.inputs[0].messages[0].content).toContain("Eine DATENLAGE aus der App ist der Frage beigefügt");
  expect(m.text).toContain("An die KI übermittelt: Kennzahlen und Befunde, Meetup");
  const n = calls.inputs.length;
  await ask(page, "Danke dir!");
  expect(calls.inputs[n].messages.at(-1).content).not.toContain("DATENLAGE");
});

test("Profil gilt als Quelle: „Zielgruppe/Technik fehlen“ trotz Profil → ein Nachfass mit Hinweis auf vorhandene Angaben; bessere Antwort übernommen", async ({ page }) => {
  const { calls } = await setupVoice(page, {
    freigaben: { kennzahlen: true },
    chat: (n) => (n === 1 ? { response: "[Annahme] Mir fehlen Informationen zur Zielgruppe und zur technischen Infrastruktur, deshalb kann ich nichts Konkretes sagen." } : { response: "[Empfehlung] Für Berufseinsteiger, die neu in der Stadt sind, schlage ich Option A … und Option B … vor, weil die Rork-App die Anmeldung schon abbildet. Erster Schritt diese Woche … Erfolg messen nach 4 Wochen." }),
  });
  await page.evaluate(async () => (profileSave("Zielgruppe: Berufseinsteiger, die neu in der Stadt sind (Testangabe).\nTechnik: App mit Rork, Daten in Supabase, Website (Testangabe).\nRahmen: allein, kleines Budget.", true), await save()));
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Welche Strategie empfiehlst du für mehr Mitglieder?");
  expect(calls.inputs[0].messages[0].content).toContain("Zielgruppe: Berufseinsteiger");
  expect(calls.inputs[0].messages[0].content).toContain("Quellen für Unternehmensdaten: das freigegebene Unternehmensprofil");
  expect(calls.chat).toBe(2);
  const why = calls.inputs[1].messages.at(-1).content;
  expect(why).toContain("Du schreibst, dass Informationen fehlen. Vorhanden sind: Unternehmensprofil mit Zielgruppe, Technik, Rahmen");
  expect(m.text).toContain("Berufseinsteiger");
});

test("Beratung ohne Bezug auf das Profil → Nachfass „zu allgemein“; ohne freigegebenes Profil keine solche Prüfung", async ({ page }) => {
  const GENERISCH = "[Empfehlung] Option A: Social Media nutzen. Option B: Flyer verteilen. Ich empfehle A, weil es günstig ist. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen.";
  const KONKRET = "[Empfehlung] Option A: Ein Donnerstags-Kleingruppentreffen speziell für Berufseinsteiger … Option B … Ich empfehle A, weil es zum kleinen Budget passt. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen.";
  const { calls } = await setupVoice(page, { chat: (n) => (n === 1 ? { response: GENERISCH } : { response: KONKRET }) });
  await page.evaluate(async () => (profileSave("Angebot: Donnerstags-Kleingruppentreffen (Testangabe).\nZielgruppe: Berufseinsteiger (Testangabe).\nRahmen: allein, kleines Budget.", true), await save()));
  await page.click('button[data-a="chatNew"]');
  const m = await ask(page, "Welche Maßnahme empfiehlst du als Erstes?");
  expect(calls.chat).toBe(2);
  expect(calls.inputs[1].messages.at(-1).content).toContain("zu allgemein");
  expect(m.text).toContain("Berufseinsteiger");
});

test("Systemnachricht bleibt unter der Worker-Grenze – auch mit langem Profil, langem Chat (Kurzfassung) und Sprachmodus; Profil vollständig", async ({ page }) => {
  const { calls } = await setupVoice(page, { chat: () => ({ response: "[Empfehlung] Antwort." }) });
  const ok = await page.evaluate(async () => {
    const p = ("Zielgruppe und Angebot ausführlich beschrieben, künstlicher Testtext. ").repeat(40).slice(0, 2440) + " ENDE-DES-PROFILS";
    profileSave(p, true);
    const c = newChat("Langer Chat");
    for (let i = 0; i < 45; i++) addMsg(c, { role: i % 2 ? "assistant" : "user", text: "Frage oder Antwort Nummer " + i + " mit etwas Text, damit die Kurzfassung lang wird.", engine: "lokal" });
    summarize(c);
    chatOpen = c.id;
    await save();
    return profileForKi().endsWith("ENDE-DES-PROFILS");
  });
  expect(ok).toBe(true);
  await page.click('button[data-a="chatNew"]');
  await page.evaluate(async () => {
    chatOpen = S.chats.find((c) => c.title === "Langer Chat").id;
    await chatSend("Welche Strategie empfiehlst du für die nächsten vier Wochen?", "voice");
  });
  expect(calls.inputs.length).toBeGreaterThan(0); // Worker hat angenommen (sonst 400 vor dem Modell)
  const sys = calls.inputs[0].messages[0].content;
  expect(sys.length).toBeLessThanOrEqual(7600);
  expect(sys).toContain("ENDE-DES-PROFILS");
  expect(await page.evaluate(() => S.chatMsgs.at(-1).engine)).toBe("ki");
  // Profil darf bis 2.500 Zeichen lang sein
  expect(await page.evaluate(() => PROFILE_MAX)).toBe(2500);
});
