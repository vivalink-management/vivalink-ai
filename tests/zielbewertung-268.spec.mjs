// 2.68.0 (Auftrag 2.68 §2): technischer Entwicklungsstand je Ziel – feste Liste, feste Stufen, feste Nutzengewichte.
// Nur Stufenwechsel einer Fähigkeit der festen Liste verändern den Wert; die Dokumentation stimmt mit der Rechnung überein.
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { FAEHIGKEITEN, STUFEN, STUFENWERT, bewertung, pruefen, zielwert } from "../scripts/zielbewertung-technik.mjs";

test("Stufen und Werte fest: sechs Stufen von „noch nicht entwickelt“ bis „im Betrieb zuverlässig nachgewiesen“", () => {
  expect(STUFEN).toEqual(["noch nicht entwickelt", "teilweise entwickelt", "vollständig implementiert", "durch automatische Tests nachgewiesen", "veröffentlicht und funktionsfähig", "im Betrieb zuverlässig nachgewiesen"]);
  expect(STUFENWERT).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  expect(pruefen()).toBe(true);
  // Ziel 3 bildet genau die 22 Aufgaben der Abhängigkeitsliste ab
  expect(FAEHIGKEITEN.filter((f) => f.ziel === 3)).toHaveLength(22);
});

test("Nur Stufenwechsel zählen: Name, Begründung oder weitere Tests/Code ohne neue Stufe verändern nichts", () => {
  const basis = bewertung().map((b) => b.nachher);
  const textGeaendert = FAEHIGKEITEN.map((f) => ({ ...f, name: f.name + " (erweitert, mehr Tests)", grund: f.grund + "; 500 neue Zeilen" }));
  expect(bewertung(textGeaendert).map((b) => b.nachher)).toEqual(basis);
  // eine Stufe höher bei einer Fähigkeit mit Nutzen 3 in Ziel 2 → genau dieser Zuwachs, sonst nichts
  const i = FAEHIGKEITEN.findIndex((f) => f.id === "z2-recherche");
  const hoeher = FAEHIGKEITEN.map((f, j) => (j === i ? { ...f, nachher: f.nachher + 1 } : f));
  const b2 = bewertung(hoeher);
  const w2 = FAEHIGKEITEN.filter((f) => f.ziel === 2).reduce((a, f) => a + f.nutzen, 0);
  expect(b2[1].nachher - basis[1]).toBeCloseTo((100 * 0.2 * FAEHIGKEITEN[i].nutzen) / w2, 0);
  expect([b2[0].nachher, b2[2].nachher]).toEqual([basis[0], basis[2]]);
  // Grenzen
  expect(zielwert(1, "nachher", FAEHIGKEITEN.map((f) => ({ ...f, nachher: 5 })))).toBe(100);
  expect(zielwert(1, "nachher", FAEHIGKEITEN.map((f) => ({ ...f, nachher: 0 })))).toBe(0);
});

test("Ungültige Einträge werden abgelehnt (Stufe, Nutzen, doppelte Kennung, fehlende Begründung)", () => {
  const f = FAEHIGKEITEN[0];
  expect(() => pruefen([{ ...f, nachher: 6 }])).toThrow(/Stufe/);
  expect(() => pruefen([{ ...f, nutzen: 4 }])).toThrow(/Nutzen/);
  expect(() => pruefen([f, f])).toThrow(/doppelt/);
  expect(() => pruefen([{ ...f, grund: "" }])).toThrow(/Begründung/);
});

test("Dokumentation = Rechnung: die Werte in docs/ZIELBEWERTUNG.md stammen aus dem Skript", () => {
  const doc = fs.readFileSync(new URL("../docs/ZIELBEWERTUNG.md", import.meta.url), "utf8");
  const fmt = (x) => String(x).replace(".", ",");
  for (const b of bewertung()) {
    const zeile = new RegExp("\\| " + b.ziel + "\\. [^|]+\\| " + fmt(b.vorher) + " % \\| " + fmt(b.nachher) + " % \\| " + (b.veraenderung >= 0 ? "\\+" : "−") + fmt(Math.abs(b.veraenderung)) + " \\|");
    expect(doc).toMatch(zeile);
  }
});
