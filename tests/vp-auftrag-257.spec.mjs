// 2.57: Der Entwicklungsauftrag aus der App nennt die ursprüngliche Fehlerkennung (TESTSZENARIO, künstliche Daten).
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";
import { auftragPruefen, auftragStoerung } from "../scripts/ki-auftrag.mjs";

test("Auftrag aus einer wiederholt erfolglosen Reparatur trägt die Fehlerkennung; geschützte Bereiche bekommen keinen Auftrag", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const it = (k) => ({ key: k, title: "Fehler „" + k.slice(4) + "“", reparaturen: [{ at: Date.now(), ok: false }, { at: Date.now(), ok: false }], versuche: [] });
    INC = { sent: [], items: { "err:lauf.fehler": it("err:lauf.fehler"), "err:sync.merge": it("err:sync.merge") } };
    const L = vpStandListe(verbesserungspotenziale(S, today(), { inc: INC, actions: [], au: null, vb: null })).aktuell;
    return L.map((v) => ({ id: v.id, json: v.auftrag ? v.auftrag.json : null }));
  });
  const lauf = r.find((v) => v.id === "rep:err:lauf.fehler");
  const P = auftragPruefen(lauf.json);
  expect(P.ok, P.grund).toBe(true);
  expect(P.auftrag.fehlerkennung).toBe("err:lauf.fehler");
  expect(auftragStoerung(P.auftrag, "1").fehlerkennung).toBe("err:lauf.fehler");
  // Synchronisierung ist geschützt (Verschlüsselung): kein Entwicklungsauftrag
  const sync = r.find((v) => v.id === "rep:err:sync.merge");
  expect(sync ? sync.json : null).toBeNull();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});
