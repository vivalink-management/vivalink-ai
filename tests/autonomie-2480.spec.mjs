// Version 2.48.0 (Auftrag des Gründers): mehr Selbstständigkeit ohne Claude. App-Seite: Schalter für den eigenen
// Korrekturablauf und die eigene Internetrecherche (nur Gründer, standardmäßig aus), Meldung von Störungen an die
// Warteschlange des Korrekturablaufs nur bei Freigabe, ehrlicher Stand der Claude-Aufgabe, 7-Tage-Messung getrennt
// nach echt/Routine/Simulation. Nur künstliche Daten; der Hintergrund-Agent ist eine Attrappe im Browser.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

/* Attrappe des Agenten: Einstellungen wie Agent 1.13.0 (korrekturAktiv/rechercheAktiv nur bei true gespeichert) */
const agentAttrappe = () => {
  window.__ag = { e: { notaus: false }, ver: 1, meldungen: [] };
  window.VL_AGENT_URL = "https://agent.example.invalid";
  agentCall = async (what, body) => {
    const A = window.__ag;
    if (what === "einstellungen") {
      if (body && body.neu) {
        if (body.ver !== A.ver) throw new Error("Version veraltet");
        const n = { ...body.neu };
        for (const k of ["korrekturAktiv", "rechercheAktiv"]) if (n[k] !== true) delete n[k];
        A.e = n;
        A.ver++;
      }
      return { ver: A.ver, einstellungen: A.e };
    }
    if (what === "technik/melden") {
      if (!A.e.korrekturAktiv) throw new Error("Korrekturablauf nicht freigegeben");
      if (!/^[a-z0-9-]{3,40}$/.test(body.id) || !/^[\w:.\-/]{2,80}$/.test(body.fehlerkennung)) throw new Error("Störung ungültig");
      A.meldungen.push(body);
      return { ok: true, id: body.id };
    }
    throw new Error("unerwartet: " + what);
  };
};

test("2.48 Schalter: standardmäßig aus, nur Gründer (Stufe 2), Agent übernimmt, protokolliert; Ausschalten entfernt die Freigabe wieder", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate(agentAttrappe);
  const r = await page.evaluate(async () => {
    const vorher = { ...(await selbstLaden()) };
    const stufe = POLICY["selbst.schalter"].lvl;
    const autoVersuch = await act("selbst.schalter", "auto", () => selbstSchalten("korrekturAktiv", true));
    const nachAuto = window.__ag.e.korrekturAktiv === true;
    const fremd = await selbstSchalten("claudeAus", true);
    return { vorher, stufe, autoOk: !!(autoVersuch && autoVersuch.ok), nachAuto, fremd: fremd.ok };
  });
  expect(r.vorher.agent).toBe(true);
  expect(r.vorher.korrekturAktiv).toBe(false);
  expect(r.vorher.rechercheAktiv).toBe(false);
  expect(r.stufe).toBe(2);
  expect(r.autoOk).toBe(false); // der Agent/Ablauf selbst darf sich nicht freischalten
  expect(r.nachAuto).toBe(false);
  expect(r.fremd).toBe(false);
  // Oberfläche: Mehr › Autonomie
  await page.evaluate(() => autonomySheet());
  await expect(page.locator("#selbstSchalter")).toContainText("Korrekturablauf: aus");
  await expect(page.locator("#selbstSchalter")).toContainText("Internetrecherche: aus");
  await expect(page.locator("#selbstSchalter")).toContainText("nie ein Merge");
  await page.locator('#selbstSchalter [data-id="korrekturAktiv:an"]').click();
  await expect(page.locator("#selbstSchalter")).toContainText("Korrekturablauf: an");
  await page.locator('#selbstSchalter [data-id="rechercheAktiv:an"]').click();
  await expect(page.locator("#selbstSchalter")).toContainText("Internetrecherche: an");
  expect(await page.evaluate(() => window.__ag.e)).toMatchObject({ korrekturAktiv: true, rechercheAktiv: true });
  await page.locator('#selbstSchalter [data-id="rechercheAktiv:aus"]').click();
  await expect(page.locator("#selbstSchalter")).toContainText("Internetrecherche: aus");
  const e = await page.evaluate(() => window.__ag.e);
  expect(e.rechercheAktiv).toBe(undefined);
  expect(e.korrekturAktiv).toBe(true);
  const prot = await page.evaluate(() => ACTIONS.filter((a) => a.name === "selbst.schalter" && a.ok).map((a) => a.detail));
  expect(prot).toEqual(expect.arrayContaining(["Eigener Korrekturablauf eingeschaltet", "Eigene Internetrecherche eingeschaltet", "Eigene Internetrecherche ausgeschaltet"]));
  expect(g.errors).toEqual([]);
});

test("2.48 Störung an den Korrekturablauf: nur bei Freigabe, nur technische geschwärzte Angaben, je Version einmal; ohne Agent unverändert", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const ohne = await page.evaluate(async () => {
    await selbstLaden();
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden (Test)");
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden (Test)");
    const u = await incidentUpdate(Date.now());
    return { agent: SELBST.agent, korrektur: SELBST.korrekturAktiv, technik: INC.items["err:render"] && INC.items["err:render"].technik, found: u.found.length };
  });
  expect(ohne.agent).toBe(false);
  expect(ohne.korrektur).toBe(false);
  expect(ohne.technik).toBe(undefined);
  await page.evaluate(agentAttrappe);
  const r = await page.evaluate(async () => {
    await incState();
    INC.items = {};
    await incSave();
    await selbstLaden();
    const aus = window.__ag.meldungen.length;
    await selbstSchalten("korrekturAktiv", true);
    kiReady = async () => false;
    const t0 = Date.now();
    logEvent("error", "render", "Ansicht für kontakt@example.invalid nicht gezeichnet (Test)");
    logEvent("error", "render", "Ansicht für kontakt@example.invalid nicht gezeichnet (Test)");
    await incidentUpdate(t0);
    await incidentUpdate(t0 + 1000);
    await incidentUpdate(t0 + 2000);
    return { aus, meldungen: window.__ag.meldungen, technik: (INC.items["err:render"] || {}).technik };
  });
  expect(r.aus).toBe(0);
  // je Störung und Version höchstens eine Meldung, auch über mehrere Prüfläufe
  const kennungen = r.meldungen.map((x) => x.fehlerkennung);
  expect(new Set(kennungen).size).toBe(kennungen.length);
  const m = r.meldungen.find((x) => x.fehlerkennung === "err:render");
  expect(m).toBeTruthy();
  expect(m.fehlerkennung).toBe("err:render");
  expect(m.id).toMatch(/^[a-z0-9-]{3,40}$/);
  expect(m.komponente).toBe("app");
  expect(JSON.stringify(r.meldungen)).not.toContain("kontakt@example.invalid");
  expect(r.technik).toBe(await page.evaluate(() => APP_VERSION));
  expect(g.errors).toEqual([]);
});

test("2.48 Ehrlicher Stand: Claude-Aufgabe ohne GitHub-Schreibzugang wird nicht als voll funktionsfähig gezeigt", async ({ page }) => {
  await open(page);
  await page.evaluate(() => autonomySheet());
  await expect(page.locator("#claudeRoutineStand")).toContainText("keinen GitHub-Schreibzugang");
  await expect(page.locator("#claudeRoutineStand")).toContainText("weder einen Zweig übertragen noch einen Pull Request anlegen");
  await expect(page.locator("#sheet")).not.toContainText("bereitet eine Korrektur auf einem eigenen Zweig vor");
  await expect(page.locator("#selbstSchalter")).toContainText("Hintergrund-Agenten");
});

test("2.48 Messung Echtbetrieb: echt oben, Routine und Simulation getrennt und nicht mitgezählt; vor dem Start ehrlicher Hinweis", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const leer = messungHtml(null);
    const vor = messungHtml({ laeuft: false, hinweis: "Messung beginnt mit dem ersten Lauf von Agent 1.13.0" });
    const m = { laeuft: true, beginn: "2026-12-17", tag: 3, abgeschlossen: false, echt: { selbstErledigt: 4, kiAnalysenOk: 9, kiAnalysenFehl: 1, kiFehlerKlassen: { zeitueberschreitung: 1 }, claudeRueckgriffe: 1, claudeGruende: { ki_nicht_ausreichend: 1 }, stoerungenSelbstBehoben: 1, serverReparaturen: 2, serverReparaturenWirksam: 1, korrekturenVorbereitet: 0, korrekturenFehlgeschlagen: 0, wirkungBelegt: 0, eingriffe: 1, kiNeurons: 3120, actionsMinuten: 0 }, routine: { routineErledigt: 40 }, simuliert: { simuliertErledigt: 3, kiOk: 2 }, jeTag: [] };
    document.body.insertAdjacentHTML("beforeend", `<div id="mTest">${messungHtml(m)}</div>`);
    document.querySelector("#agMessung").open = true;
    return { leer, vor };
  });
  expect(r.leer).toBe("");
  expect(r.vor).toContain("noch nicht gestartet");
  const t = page.locator("#mTest #agMessung");
  await expect(t).toContainText("Tag 3 von 7");
  await expect(t).toContainText("selbstständig erledigt4");
  await expect(t).toContainText("Rückgriffe auf Claude1");
  await expect(t).toContainText("Gründe für Claude: ki nicht ausreichend 1");
  await expect(t).toContainText("Routine 40 · Simulation/Prüfaufrufe 5");
  await expect(t).toContainText("erst nach deiner Übernahme");
  expect(g.errors).toEqual([]);
});
