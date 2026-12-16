// Vorgabe des Gründers (03.12.2026): Automatische Störungsmeldungen an Claude enthalten keine vertraulichen
// Unternehmensdaten, keine Zugangsdaten und keine personenbezogenen Kundendaten und verursachen keine Kosten.
// Geprüft wird das tatsächlich gesendete Paket (Aufgaben-Postfach, Abschnitt „alarme“) mit künstlichen Daten, die
// absichtlich in Fehlermeldungen geraten (z. B. Browser übernehmen Ausschnitte der Eingabe in JSON-Fehlermeldungen).
import { test, expect } from "@playwright/test";
import { open, guard } from "./helpers.mjs";

const GEHEIM = [
  "Erika Beispielkundin",
  "kunde@example.org",
  "+1 555 0142 789",
  "DE89 3704 0044 0532 0130 00",
  "DE89370400440532013000",
  "sk_test_0123456789abcdefABCDEF0123",
  "https://example.org/rechnung?token=abc",
  "Umsatz 48210",
  "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig",
];

test("Störungsmeldung an Claude: nur technische Angaben – keine Namen, Kontakte, IBAN, Tokens, Links oder Unternehmenszahlen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async (G) => {
    LOG.length = 0;
    // künstliche Fehler, in deren Meldung vertrauliche Inhalte geraten sind
    const msgs = [
      `SyntaxError: Unexpected token 'E', "${G[0]} ${G[1]}" is not valid JSON @ sync.js:512`,
      `Kontakt ${G[2]} IBAN ${G[3]} / ${G[4]}`,
      `Anfrage fehlgeschlagen ${G[6]} Authorization: ${G[8]} Schlüssel ${G[5]}`,
      `Wert „${G[7]}“ abgelehnt`,
    ];
    // ab 2.47: „storage.save“ repariert die App zuerst selbst (erneut speichern + Funktionsprüfung) und meldet ihn dann gar
    // nicht mehr an Claude – für die Datenschutzprüfung daher ein Speicherfehler ohne sicheres Reparaturverfahren
    for (const m of msgs) for (let i = 0; i < 2; i++) logEvent("error", "storage.load", m);
    for (const m of msgs) for (let i = 0; i < 3; i++) logEvent("error", "js.error", m);
    const now = Date.now();
    INC = { items: {}, sent: [] };
    await incidentUpdate(now);
    const alarme = await incidentAlarms(now + 1000);
    return { alarme, json: JSON.stringify(alarme), lvl: POLICY["incident.report"].lvl };
  }, GEHEIM);
  expect(r.alarme.length).toBeGreaterThan(0);
  for (const x of GEHEIM) expect(r.json, x).not.toContain(x);
  for (const teil of ["Erika", "Beispielkundin", "example.org", "0142", "3704", "sk_test", "eyJ", "48210", "token="]) expect(r.json, teil).not.toContain(teil);
  // technische Angaben bleiben erhalten (Fehlerart, Fundstelle, Version)
  expect(r.alarme[0].titel).toContain("storage.load"); // Fehlercode bleibt
  expect(r.alarme[0].details).toContain("abgelehnt"); // Meldung ohne Inhalte bleibt lesbar
  expect(r.alarme[0].version).toMatch(/^\d+\.\d+\.\d+$/);
  // nur erlaubte Felder
  // ab 2.46: zusätzlich der vollständige Reparaturauftrag – die Prüfung oben (GEHEIM, Teile) umfasst ihn bereits
  for (const a of r.alarme) expect(Object.keys(a).sort()).toEqual(["analyse", "art", "auftrag", "details", "gemeldet", "id", "seit", "titel", "version"]);
  for (const a of r.alarme) expect(a.auftrag.diagnose.startsWith(a.details)).toBe(true);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test("Störungsmeldungen verursachen keine Kosten: höchstens 3 je Woche, nur das vorhandene Postfach; KI-Analyse (ab 2.47) nur über den eigenen kostenlosen KI-Worker, höchstens 3 je Tag", async ({ page }) => {
  await open(page);
  const src = await page.evaluate(() => [incidentUpdate, incidentAuto, incidentAlarms, incidentAnalyse, incidentPruefung, incidentReparieren].map((f) => f.toString()).join("\n"));
  expect(src).not.toMatch(/kiCall|\/v1\/ki|fetch\(/);
  expect(await page.evaluate(() => INC_LIM.maxWeek)).toBe(3);
  // ab 2.47 (Auftrag des Gründers: unbekannte Fehler zuerst durch den eigenen KI-Worker analysieren): genau eine Stelle ruft
  // die KI, nur über den vorhandenen Zugang (kiCall → eigener Worker im kostenlosen Kontingent), mit Tagesgrenze, ohne fetch
  const ki = await page.evaluate(() => ({ src: incidentKiAnalyse.toString(), max: INC_KI.maxTag }));
  expect(ki.max).toBe(3);
  expect(ki.src).toMatch(/kiCall\("\/v1\/ki\/chat"/);
  expect(ki.src).not.toMatch(/fetch\(/);
  expect(ki.src).toMatch(/incSafe\(it\.title/);
});
