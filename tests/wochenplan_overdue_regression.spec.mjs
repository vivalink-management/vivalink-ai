import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

test("Wochenplan: überfällige Aufgaben erscheinen heute (Regression)", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    // Aufgabe mit Frist gestern (überfällig)
    const gestern = addDays(today(), -1);
    S.tasks = [{ id: "t1", title: "Überfällige Aufgabe", src: "aufgabe", due: gestern, done: false }];
    await save();
    return wochenplanText(wochenplan(S, 0, today(), null)).some((line) => line.includes("Überfällige Aufgabe"));
  });
  expect(r).toBe(true);
  expect(g.errors).toEqual([]);
});
