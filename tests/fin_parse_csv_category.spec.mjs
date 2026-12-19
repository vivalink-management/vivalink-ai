import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";

const CSV = `Datum,Betrag,Beschreibung
2026-06-03,245.50,Stripe Zahlung
2026-06-04,-120.00,Raum Miete`;

test("CSV-Parsing: positive Beträge werden als Einnahme und negative als Ausgabe kategorisiert", async ({
  page,
}) => {
  await open(page);
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="fin"]');
  await page.click('button[data-a="finCsv"]');
  await page.fill("#finCsvText", CSV);
  await page.click('button[data-a="finCsvCheck"]');
  await expect(page.locator("#finCsvRes")).toContainText("2 neue Buchungen");
  const rows = await page.evaluate(() => FIN_UI.csv?.rows ?? []);
  // erste Zeile: positive Betrag → Einnahme → Meetup-Tickets
  expect(rows[0].art).toBe("einnahme");
  expect(rows[0].kat).toBe("Meetup-Tickets");
  // zweite Zeile: negativer Betrag → Ausgabe → Location und Raummiete
  expect(rows[1].art).toBe("ausgabe");
  expect(rows[1].kat).toBe("Location und Raummiete");
});
