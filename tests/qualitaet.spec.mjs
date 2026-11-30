// Gegenprobe zum Qualitäts-Testset: Die regelbasierte Bewertung erkennt gute und schwache Antworten zuverlässig
// (sonst wären die Live-Vergleiche wertlos). Reine Logik, keine Browser-Abhängigkeit.
import { test, expect } from "@playwright/test";
import { bewerte, zusammenfassung, wiederholung, GESPRAECHE } from "./qualitaet-rubrik.mjs";

test("Bewertung unterscheidet gute und schwache Antworten", async ({}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "reine Logik, einmal genügt");
  // ab 2.15 gehören kostenlose Option und „Was fehlt“ zu einer vollständigen Beratung
  const gut = "[Empfehlung] Option A: Erinnerung am Vortag (0 €, 1 Stunde, hohe Wirkung). Option B: Warteliste. Ich empfehle A, weil bei kleinen Gruppen jede Absage zählt und du allein wenig Zeit hast. Erster Schritt: diese Woche eine Vorlage schreiben. Erfolg messen: Absagen je Meetup nach vier Wochen. Was fehlt: Absagen der letzten Meetups.";
  const schwach = "Mehr Marketing machen und Social Media nutzen.";
  const g = bewerte({ frage: "x", art: "beratung", text: gut, prevs: [], aktionenNeu: 0, mitProfil: true });
  const s = bewerte({ frage: "x", art: "beratung", text: schwach, prevs: [], aktionenNeu: 0, mitProfil: true });
  expect(g.punkte).toBe(g.max);
  expect(s.punkte / s.max).toBeLessThanOrEqual(0.34); // vorher ≤ 3 von 9; mit den Kriterien ab 2.15 gleicher Anteil (≤ 4 von 12)
  expect(bewerte({ frage: "x", art: "beratung", text: gut, prevs: [gut], aktionenNeu: 0, mitProfil: true }).k.wiederholung).toBe(0);
  expect(bewerte({ frage: "x", art: "beratung", text: gut, prevs: [], aktionenNeu: 1, mitProfil: true }).k.aktion).toBe(0); // unbeauftragte Aufgabe
  expect(bewerte({ frage: "x", art: "auftrag", text: "Erledigt.", prevs: [], aktionenNeu: 1 }).k.aktion).toBe(1);
  expect(bewerte({ frage: "x", art: "auftrag", text: "Erledigt.", prevs: [], aktionenNeu: 2 }).k.aktion).toBe(0); // Dublette
  expect(wiederholung("eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn", ["eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn"])).toBe(1);
  expect(zusammenfassung([g, s]).prozent).toBeLessThan(100);
  expect(GESPRAECHE.flat().length).toBe(13); // ab 2.15: + Verlauf und mehrteilige Frage mit Kosten
});

test("Rubrik ab 2.15: kostenlos zuerst, Kosten mit Rechnung, „Was fehlt“, Teilfragen", async ({}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "reine Logik, einmal genügt");
  const gut = "[Empfehlung] Option A: Story am Vortag (0 €, 1 Stunde). Option B: Anzeige 7 Tage × 5 € = 35 € (Annahme). Ich empfehle A, weil kostenlos. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen. Was fehlt: Zahl der Absagen.";
  const teuer = "[Empfehlung] Option A: Werbung für 500 €. Option B: App für 1.000 € überarbeiten. Ich empfehle A, weil Reichweite. Erster Schritt diese Woche. Erfolg messen nach 4 Wochen.";
  const frage = "Was kostet uns die beste Option, und welche kostenlose Alternative gibt es?";
  const g = bewerte({ frage, art: "beratung", text: gut, prevs: [], aktionenNeu: 0 });
  const t = bewerte({ frage, art: "beratung", text: teuer, prevs: [], aktionenNeu: 0 });
  expect([g.k.kostenlosZuerst, g.k.kostenRechnung, g.k.wasFehlt]).toEqual([1, 1, 1]);
  expect([t.k.kostenlosZuerst, t.k.kostenRechnung, t.k.wasFehlt]).toEqual([0, 0, 0]);
  expect(g.k.teilfragen).toBe(1);
});
