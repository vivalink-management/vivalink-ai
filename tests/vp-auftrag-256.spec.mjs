// 2.56: Entwicklungsauftrag aus einem Verbesserungspotenzial – maschinenlesbar für den geschützten Korrekturablauf – und
// Übernahme des Laufergebnisses in den Bearbeitungsstand (TESTSZENARIO, künstliche Daten, keine echten Geschäftsdaten).
// Der Auftrag wird in Node mit derselben Prüfung gelesen wie im Ablauf (scripts/ki-auftrag.mjs).
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";
import { auftragPruefen, auftragStoerung } from "../scripts/ki-auftrag.mjs";

const sauber = (g) => {
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
};
const INC_SETZEN = () => {
  INC = { sent: [], items: { "err:render.liste": { key: "err:render.liste", title: "Fehler „render.liste“", reparaturen: [{ at: Date.now(), ok: false }, { at: Date.now(), ok: false }], versuche: [] } } };
};

test("Auftrag aus der App ist ohne Nacharbeit für den Ablauf gültig; ohne erfundene Abnahmefälle; nichts gestartet", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate((inc) => {
    new Function(inc)();
    const vor = { tasks: liveTasks().length, grants: liveGrants().length, actions: ACTIONS.length };
    const v = vpStandListe(verbesserungspotenziale(S, today(), { inc: INC, actions: [], au: null, vb: null })).aktuell.find((x) => x.id === "rep:err:render.liste");
    return { json: v.auftrag.json, key: vpSchluessel(v.id), nach: { tasks: liveTasks().length, grants: liveGrants().length, actions: ACTIONS.length }, vor };
  }, "(" + INC_SETZEN.toString() + ")()");
  const P = auftragPruefen(r.json);
  expect(P.ok, P.grund).toBe(true);
  expect(P.auftrag).toMatchObject({ art: "fehlerbehebung", kennung: r.key, herkunft: "app", faelle: null }); // keine erfundenen Ein-/Ausgabewerte
  expect(P.auftrag.abnahmekriterien.length).toBeGreaterThanOrEqual(3);
  expect(P.auftrag.anforderung).toContain("render.liste");
  // ab 2.57: Fehlerkennung = ursprüngliche Störung (Analyse findet die Meldestelle), Auftragskennung bleibt für die Rückmeldung
  expect(auftragStoerung(P.auftrag, "1")).toMatchObject({ fehlerkennung: "err:render.liste", kennung: r.key });
  expect(r.nach).toEqual(r.vor); // Vorbereiten startet nichts, legt keine Aufgabe und keine Freigabe an
  sauber(g);
});

test("Ergebnis des Korrekturlaufs wird übernommen: bestanden → getestet, Freigabe erforderlich; ohne Lösung → weiterbearbeitet; fremde Kennung ohne Wirkung", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate((inc) => {
    new Function(inc)();
    const V = verbesserungspotenziale(S, today(), { inc: INC, actions: [], au: null, vb: null });
    const k = vpSchluessel("rep:err:render.liste");
    const z = (items) => vpStandListe(V, S, today(), items).aktuell.find((x) => x.id === "rep:err:render.liste");
    const ohne = z([]);
    const fremd = z([{ titel: "Entwicklungsauftrag umgesetzt (Entwurf) [vp_anderes_123]", detail: "", at: 5 }]);
    const fehl = z([{ titel: "Entwicklungsauftrag ohne Lösung [" + k + "]", detail: "Kein sicherer Vorschlag (fehlgeschlagen).", at: 5 }]);
    const ok = z([
      { titel: "Entwicklungsauftrag ohne Lösung [" + k + "]", detail: "", at: 5 },
      { titel: "Entwicklungsauftrag umgesetzt (Entwurf) [" + k + "]", detail: "Entwurf: https://github.com/vivalink-management/vivalink-ai/pull/99. Zusammengeführt wird nur durch dich.", at: 9 },
    ]);
    return {
      ohne: [ohne.stufe, ohne.getestet, ohne.ergebnis],
      fremd: [fremd.stufe, fremd.ergebnis],
      fehl: [fehl.stufe, fehl.getestet, fehl.ergebnis.art, fehl.grund],
      ok: [ok.stufe, ok.getestet, ok.ergebnis.art, ok.ergebnis.link, ok.ergebnis.versuche, vpPfad(ok.stufe, ok)],
    };
  }, "(" + INC_SETZEN.toString() + ")()");
  expect(r.ohne).toEqual(["freigabe", false, null]);
  expect(r.fremd).toEqual(["freigabe", null]);
  expect(r.fehl.slice(0, 3)).toEqual(["freigabe", false, "ohne"]);
  expect(r.fehl[3]).toMatch(/weiterbearbeitet: Ursache tiefer analysieren/);
  expect(r.ok.slice(0, 5)).toEqual(["freigabe", true, "bereit", "https://github.com/vivalink-management/vivalink-ai/pull/99", 2]);
  expect(r.ok[5]).toBe("erkannt ✓ → untersucht ✓ → priorisiert ✓ → selbstständig lösbar ✓ → getestet ✓ → Freigabe erforderlich ✓ → abgeschlossen (offen)");
  sauber(g);
});

test("Anzeige im Paket-Fenster: Auftrag für den Ablauf aufklappbar und kopierbar, Ergebnis des Laufs sichtbar – kein neuer Menüpunkt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate((inc) => {
    new Function(inc)();
    AGENT.items = [{ id: "t1", titel: "Entwicklungsauftrag umgesetzt (Entwurf) [" + vpSchluessel("rep:err:render.liste") + "]", detail: "Entwurf: https://github.com/vivalink-management/vivalink-ai/pull/99.", at: Date.now() }];
    arbeitSheet();
  }, "(" + INC_SETZEN.toString() + ")()");
  const li = page.locator('#apVerbesserung li[data-vp="rep:err:render.liste"]');
  await expect(li.locator(".vp-stand")).toContainText("getestet ✓");
  await expect(li.locator(".vp-ergebnis")).toContainText("alle verbindlichen Prüfungen bestanden");
  await li.locator("details.vp-ablauf > summary").click();
  await expect(li.locator("textarea.vp-json")).toHaveValue(/"art":"fehlerbehebung"/);
  await expect(li.locator('button[data-a="vpKopie"]')).toHaveText("Auftrag für den Ablauf kopieren");
  await li.locator('button[data-a="vpKopie"]').click();
  await expect(page.locator("#toast")).toContainText(/Kopiert|Markiert/);
  sauber(g);
});
