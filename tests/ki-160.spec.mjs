// KI-Worker 1.6.0 (Gründer-Freigabe 22.12.2026, Bereitstellung durch den Gründer über den geschützten Ablauf):
// Gesamtbudget 7.200 Neuronen je Tag für alle Pfade gemeinsam; kostenpflichtiges DeepSeek-Modell nicht mehr wählbar.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { BUDGET, AGENT_BUDGET, CODE, CODE_MODELLE, CODE_STANDARD, LANG_AB_REST, KI_VERSION, rateVon } from "../server/ki-core.mjs";
import { PROBE_MODELLE } from "../scripts/ki-formatprobe.mjs";

test("1.6.0 Grenzen: Gesamtbudget 7.200, Teilbudgets passen hinein, nichts erhöht", () => {
  expect(KI_VERSION).toBe("1.6.0");
  expect(BUDGET).toBe(7200);
  expect(BUDGET).toBeLessThanOrEqual(10000 - 2800); // Abstand zur kostenlosen Tagesmenge für Schätzfehler
  expect(AGENT_BUDGET).toBe(4000); // unverändert, liegt innerhalb des Gesamtbudgets
  expect(CODE).toMatchObject({ budget: 2400, aufrufeJeTag: 6 }); // unverändert
  expect(AGENT_BUDGET + CODE.budget).toBeLessThanOrEqual(BUDGET);
  expect(BUDGET - AGENT_BUDGET).toBeGreaterThanOrEqual(3200); // dem Chat bleiben mindestens 3.200
  expect(LANG_AB_REST).toBeLessThan(BUDGET);
});

test("1.6.0 Modelle: DeepSeek (nur mit bezahltem Zahlungsmittel) weder im Worker noch im Korrekturablauf noch in der Formatprobe wählbar", () => {
  const alle = Object.keys(CODE_MODELLE);
  expect(alle).toHaveLength(5);
  expect(alle).toContain(CODE_STANDARD);
  for (const m of alle) expect(m).not.toMatch(/deepseek|kimi|glm|inkling/i);
  for (const m of PROBE_MODELLE) expect(alle).toContain(m);
  // unbekannte Modelle werden mit dem höchsten Satz geschätzt (nie unterschätzt)
  expect(rateVon("@cf/deepseek-ai/deepseek-v4.1-flash-1214")[1]).toBeGreaterThanOrEqual(400000 / 1e6);
  const wf = readFileSync(new URL("../.github/workflows/ki-korrektur.yml", import.meta.url), "utf8");
  expect(wf).not.toMatch(/deepseek/i);
  for (const m of alle) expect(wf).toContain('"' + m + '"');
});
