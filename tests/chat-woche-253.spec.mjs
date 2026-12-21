// 2.53 – Claude-Korrektur (nach gescheiterten KI-Versuchen am 19.12.2026): Der lokale Chat meldete bei
// „Was ist diese Woche fällig?“ nie eine Aufgabe (Datumsvergleich ergab NaN). Künstliche Daten (TESTSZENARIO).
import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";

test("Chat-Werkzeug Aufgaben: diese und nächste Woche fällig werden genannt, Überfälliges getrennt", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const [mo, so] = weekBounds(0);
    const [mo2] = weekBounds(1);
    const t = today();
    const mk = (id, title, due) => ({ id, title, due, prio: "mittel", area: "Organisation", done: false, updatedAt: Date.now() });
    S.tasks = S.tasks.filter((x) => !/^ts-/.test(x.id));
    S.tasks.push(
      mk("ts-heute", "TESTSZENARIO: Heute fällig", t),
      mk("ts-sonntag", "TESTSZENARIO: Bis Sonntag", so),
      mk("ts-alt", "TESTSZENARIO: Überfällig", addDays(t, -2)),
      mk("ts-naechste", "TESTSZENARIO: Nächste Woche", addDays(mo2, 1)),
    );
    await save();
    const txt = (B) => B.map((b) => b.t).join("\n");
    return { diese: txt(TOOLS.aufgaben.run({ woche: "diese" })), naechste: txt(TOOLS.aufgaben.run({ woche: "naechste" })), mo };
  });
  const diese = r.diese.split("\n").find((l) => l.startsWith("Diese Woche fällig: ")) || "";
  expect(diese).toContain("TESTSZENARIO: Heute fällig");
  expect(diese).toContain("TESTSZENARIO: Bis Sonntag");
  expect(diese).not.toContain("TESTSZENARIO: Überfällig");
  expect(diese).not.toContain("TESTSZENARIO: Nächste Woche");
  expect(r.diese).toMatch(/Überfällig: .*TESTSZENARIO: Überfällig/);
  const naechste = r.naechste.split("\n").find((l) => l.startsWith("Nächste Woche fällig: ")) || "";
  expect(naechste).toContain("TESTSZENARIO: Nächste Woche");
  expect(naechste).not.toContain("TESTSZENARIO: Heute fällig");
});
