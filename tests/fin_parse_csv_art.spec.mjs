import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";

const CSV = `Datum,Betrag,Beschreibung
2026-01-01,100,Positive Betrag
2026-01-02,-50,Negativer Betrag`;

test("CSV-Parsing: positive Beträge werden als Einnahme, negative als Ausgabe klassifiziert", async ({
  page,
}) => {
  await open(page);
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="fin"]');
  await page.click('button[data-a="finCsv"]');
  await page.fill("#finCsvText", CSV);
  await page.click('button[data-a="finCsvCheck"]');
  await expect(page.locator("#finCsvRes")).toContainText("2 neue Buchungen");
  await page.click('button[data-a="finCsvDo"]');
  const rows = await page.evaluate(() =>
    S.fin.map((r) => ({ art: r.art, betrag: r.betrag, datum: r.datum, text: r.text })),
  );
  expect(rows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ art: "einnahme", betrag: 100, datum: "2026-01-01" }),
      expect.objectContaining({ art: "ausgabe", betrag: 50, datum: "2026-01-02" }),
    ]),
  );
});
