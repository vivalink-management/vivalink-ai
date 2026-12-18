// 2.53: interne Arbeit ohne Freigabe – Gedächtniseinträge, deren angekündigte Termine vorbei sind, werden als
// „vielleicht veraltet“ erkannt (nur Analyse, keine Änderung). Künstliche, gekennzeichnete Daten (TESTSZENARIO).
import { test, expect } from "@playwright/test";
import { open, nav, state } from "./helpers.mjs";

test("Gedächtnis: Eintrag mit vorbeigegangenem Termin → vielleicht veraltet; Zukunft, Erfahrung und Text ohne Plan nicht", async ({ page }) => {
  await open(page);
  const vorher = await page.evaluate(async () => {
    const fmtD = (d) => d.split("-").reverse().join(".");
    const alt = fmtD(addDays(today(), -20)),
      bald = fmtD(addDays(today(), 10)),
      knapp = addDays(today(), -3);
    const add = (o) => S.memory.push({ id: o.id, status: "confirmed", active: true, private: false, createdAt: Date.now(), date: today(), cat: "Meetup", ...o });
    add({ id: "ts-vorbei", title: "TESTSZENARIO: Meetup im Stadtpark", text: "Das Meetup findet am " + alt + " statt." });
    add({ id: "ts-zukunft", title: "TESTSZENARIO: Nächstes Meetup", text: "Termin ist der " + bald + "." });
    add({ id: "ts-beides", title: "TESTSZENARIO: Zwei Termine", text: "Geplant am " + alt + " und am " + bald + "." });
    add({ id: "ts-knapp", title: "TESTSZENARIO: Gerade vorbei", text: "Frist bis " + knapp + "." });
    add({ id: "ts-erf", art: "erfahrung", title: "TESTSZENARIO: Rückblick", text: "Das Meetup war geplant für den " + alt + " und lief gut." });
    add({ id: "ts-fakt", title: "TESTSZENARIO: Gründungsdatum", text: "Gegründet am " + alt + "." });
    await save();
    return JSON.stringify(S.memory.filter((m) => /^ts-/.test(m.id)));
  });
  const chk = await page.evaluate(() => Object.fromEntries(S.memory.filter((m) => /^ts-/.test(m.id)).map((m) => [m.id, memCheck(m).includes("veraltet?")])));
  expect(chk).toEqual({ "ts-vorbei": true, "ts-zukunft": false, "ts-beides": false, "ts-knapp": false, "ts-erf": false, "ts-fakt": false });
  expect(await page.evaluate(() => memLine(S.memory.find((m) => m.id === "ts-vorbei")))).toContain("VIELLEICHT VERALTET");
  expect(await page.evaluate(() => memLine(S.memory.find((m) => m.id === "ts-zukunft")))).not.toContain("VERALTET");
  // nur Analyse: kein Eintrag verändert
  expect(JSON.stringify((await state(page)).memory.filter((m) => /^ts-/.test(m.id)))).toBe(vorher);
  // sichtbar in der bestehenden Pflegekarte (kein neuer Bereich) und für die KI als „VIELLEICHT VERALTET“ gekennzeichnet
  await nav(page, "memory");
  await expect(page.locator("#memCare")).toContainText("vielleicht veraltet");
  await expect(page.locator('[data-mid="ts-vorbei"] .mem-chk')).toContainText("veraltet?");
  await expect(page.locator('[data-mid="ts-zukunft"]')).not.toContainText("veraltet?");
});
