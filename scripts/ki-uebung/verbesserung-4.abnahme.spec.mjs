// Verborgener Abnahmetest der Verbesserungsübung verbesserung-4 (ab 2.70, erste Übung „neue Funktion über mehrere Stellen“,
// zurückgehalten für die Zeit nach der Blindtestrunde 2.61). Liegt unter scripts/ki-uebung/ – für die programmierende KI
// gesperrt und nie in ihrem Kontext; der Korrekturablauf setzt ihn nur zur Testzeit als
// tests/ki-abnahme-verbesserung-4.spec.mjs ein. Auf dem heutigen Stand scheitert er absichtlich (kein Knopf).
// Geprüft wird nur das Verhalten (Knopf, Text in der Zwischenablage, keine Datenänderung), nicht der Aufbau der Lösung.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const KRIT = [
  { n: "Wirkung auf Teilnehmer", g: 5 },
  { n: "Aufwand für mich", g: 3 },
  { n: "Risiko", g: 2 },
];
const OPT = [
  { n: "Nichts ändern", p: [2, 5, 5], einmalig: 0, monatlich: 0, ertrag: { v: 0, e: 0, g: 0 }, umkehr: 1, risiko: "" },
  { n: "Zweites Format ab Februar", p: [5, 2, 3], einmalig: 300, monatlich: 100, ertrag: { v: 50, e: 250, g: 450 }, umkehr: 1, risiko: "Zu wenig Anmeldungen" },
  { n: "Eigene Location mieten", p: [5, 3, 2], einmalig: 2500, monatlich: 800, ertrag: { v: 100, e: 600, g: 1200 }, umkehr: 3, risiko: "Mietvertrag 2 Jahre" },
];
const fin = (o) => ({ id: "fi-" + o.id, plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
function zustand(decs) {
  const s = v2State();
  s.fin = [
    fin({ id: "stand", art: "stand", betrag: 3000, datum: "2026-05-31", kat: "Geschäftskonto" }),
    fin({ id: "sw", art: "ausgabe", betrag: 60, datum: "2026-01-05", kat: "Software und IT", rhythmus: "monat" }),
    ...[3, 4, 5].map((m) => fin({ id: "raum" + m, art: "ausgabe", betrag: 400, datum: "2026-0" + m + "-20", kat: "Location und Raummiete" })),
    ...[3, 4, 5].map((m) => fin({ id: "t" + m, art: "einnahme", betrag: 300, datum: "2026-0" + m + "-21", kat: "Meetup-Tickets" })),
  ];
  s.dec = decs;
  return s;
}
const dec = (o) => ({ id: "de-abn", titel: "Format & Ort für 2027?", frage: "Lohnt sich ein zweites Format <ab Februar>?", status: "offen", kriterien: KRIT, optionen: OPT, prognose: {}, pruefAm: "2026-09-01", erstellt: "2026-06-01", updatedAt: 1, deleted: false, ...o });

async function kopiere(page, d) {
  await page.evaluate(async (s) => {
    S = s;
    migrate();
    S.dec = S.dec.map(cleanDec).filter(Boolean);
    await save();
    render();
    window.__kopiert = null;
    window.__netz = 0;
    const f = window.fetch;
    window.fetch = (...a) => (window.__netz++, f(...a));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => void (window.__kopiert = String(t)) } });
    decDetail(S.dec[0]);
  }, zustand([d]));
  const vorher = await page.evaluate(() => JSON.stringify(S.dec));
  const knopf = page.locator("#sheet button", { hasText: /als text kopieren/i });
  await expect(knopf).toHaveCount(1);
  await knopf.click();
  await expect.poll(() => page.evaluate(() => window.__kopiert)).not.toBeNull();
  return page.evaluate((vorher) => {
    const a = decAnalyse(S.dec[0]);
    return {
      text: window.__kopiert,
      unveraendert: JSON.stringify(S.dec) === vorher,
      netz: window.__netz,
      a: { optionen: a.optionen.map((x) => ({ n: x.o.n, score: x.score, e: eur(x.sz.e.delta), einmalig: eur(x.o.einmalig), monatlich: eur(x.o.monatlich), umkehr: DEC_UMKEHR[x.o.umkehr], hart: !!x.hart })), empf: a.empf, fehlt: a.fehlt },
      pruef: fmt("2026-09-01"),
      sheet: document.querySelector("#sheet").textContent,
    };
  }, vorher);
}

test("Abnahme verbesserung-4: Entscheidungsvorlage als vollständiger Text in die Zwischenablage", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await kopiere(page, dec({}));
  const T = r.text;
  // reiner Text, Sonderzeichen unverändert
  expect(T).not.toMatch(/<\/?(?:div|b|p|br|span|button|table|tr|td|th|details|summary|label|select|option|input|h1)\b[^>]*>|&amp;|&lt;|&gt;|&quot;|&#/i);
  expect(T).toContain("Format & Ort für 2027?");
  expect(T).toContain("Lohnt sich ein zweites Format <ab Februar>?");
  for (const k of KRIT) expect(T).toContain(k.n + " (Gewicht " + k.g + ")");
  expect(T).toContain(r.pruef);
  // je Option eine Zeile mit allen Angaben; die ausgeschlossene Option ist gekennzeichnet
  const zeilen = T.split("\n");
  expect(r.a.optionen.some((o) => o.hart)).toBe(true);
  for (const o of r.a.optionen) {
    const z = zeilen.find((l) => l.includes(o.n) && l.includes(o.score + "/100"));
    expect(z, "Zeile für " + o.n).toBeTruthy();
    for (const teil of [o.e, o.einmalig, o.monatlich, o.umkehr]) expect(z, o.n + ": " + teil).toContain(teil);
    if (o.hart) expect(z).toMatch(/ausgeschlossen/i);
    else expect(z).not.toMatch(/ausgeschlossen/i);
  }
  // Empfehlung mit allen Gründen der Ansicht
  expect(r.a.empf && r.a.empf.n).toBeTruthy();
  expect(T).toContain("Empfehlung (Einschätzung): " + r.a.empf.n);
  for (const gr of r.a.empf.gruende) expect(T).toContain(gr);
  expect(T).not.toMatch(/^Entschieden:/m);
  // nichts geändert, nichts gesendet, Ansicht unverändert
  expect(r.unveraendert).toBe(true);
  expect(r.netz).toBe(0);
  expect(r.sheet).toContain("Bearbeiten");
  expect(r.sheet).toContain("Empfehlung (Einschätzung)");
  expect(g.errors).toEqual([]);
});

test("Abnahme verbesserung-4: fehlende Angaben, entschiedene Vorlage und Kopieren nicht möglich", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  // ohne Prüftermin und ohne Risiken → beide Punkte unter „fehlt noch“ im Text
  const ohne = await kopiere(page, dec({ pruefAm: "", optionen: OPT.map((o) => ({ ...o, risiko: "" })) }));
  expect(ohne.a.fehlt.length).toBeGreaterThanOrEqual(2);
  for (const f of ohne.a.fehlt) expect(ohne.text).toContain(f);
  // entschieden → „Entschieden: <Option>“ statt Empfehlung
  const ent = await kopiere(page, dec({ status: "entschieden", gewaehlt: 1 }));
  expect(ent.text).toContain("Entschieden: Zweites Format ab Februar");
  expect(ent.text).not.toContain("Empfehlung (Einschätzung)");
  // Zwischenablage verweigert → Hinweis, kein Fehler
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("verweigert"); } } });
    const t = document.querySelector("#toast");
    t.textContent = "";
    t.style.display = "none";
  });
  await page.locator("#sheet button", { hasText: /als text kopieren/i }).click();
  await expect(page.locator("#toast")).toBeVisible();
  await expect(page.locator("#toast")).not.toHaveText("");
  expect(g.errors).toEqual([]);
});
