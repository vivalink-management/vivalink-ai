// Version 2.47.0 (Auftrag des Gründers vom 16.12.2026): Unabhängigkeit von Claude. Störungen zuerst selbst reparieren
// (sichere Verfahren, Wirkung per Funktionsprüfung bestätigt, Schleifenschutz), unbekannte Fehler zuerst durch den
// eigenen KI-Worker analysieren, Claude nur, wenn beides nachweislich nicht reicht; Claude-Anbindung abschaltbar.
// Nur künstliche Daten; KI-Worker und Synchronisierung sind Attrappen im Browser (keine Netzaufrufe nach außen).
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

test("2.47 Reparaturverfahren: Speicherfehler → erneut speichern + Funktionsprüfung → behoben ohne Claude; ältere Protokolleinträge zählen danach nicht mehr", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    logEvent("error", "storage.save", "Speichern fehlgeschlagen (Test)");
    logEvent("error", "storage.save", "Speichern fehlgeschlagen (Test)");
    const t0 = Date.now(); // wie im Betrieb: Prüfung nach dem Protokollieren (sonst lägen die Einträge unter Last nach t0)
    const u = await incidentUpdate(t0);
    const it = INC.items["err:storage.save"];
    const z = incidentZahlen();
    const nachher = incidentScan(t0 + 1000).some((f) => f.key === "err:storage.save");
    const al = await incidentAlarms(t0 + 1000);
    return { gesendet: u.sent.length, repariert: u.repariert.length, behoben: !!it.resolvedAt, bestaetigt: it.bestaetigt, versuche: it.reparaturen.length, ok: it.reparaturen[0].ok, internBehoben: z.internBehoben, wirksam: z.reparaturenWirksam, nachher, alarme: al.length, protokoll: ACTIONS.some((a) => a.name === "incident.reparatur" && a.ok), stufe: incidentStufe(it).k };
  });
  expect(r.gesendet).toBe(0);
  expect(r.repariert).toBe(1);
  expect(r.behoben).toBe(true);
  expect(r.bestaetigt).toMatch(/Interne Reparatur „Daten erneut speichern.*Schreib- und Lesetest des Gerätespeichers bestanden/);
  expect(r.versuche).toBe(1);
  expect(r.ok).toBe(true);
  expect(r.internBehoben).toBe(1);
  expect(r.wirksam).toBe(1);
  expect(r.nachher).toBe(false);
  expect(r.alarme).toBe(0);
  expect(r.protokoll).toBe(true);
  expect(r.stufe).toBe("behoben");
  expect(g.errors).toEqual([]);
});

test("2.47 Schleifenschutz: unwirksame Reparatur höchstens 2× in 24 h mit 30 Min. Abstand, Claude erst danach; kein dritter Versuch, keine Endlosschleife", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const t0 = Date.now();
    let aufrufe = 0;
    syncCfg = async () => ({ vid: "x" });
    syncOnce = async () => (aufrufe++, { ok: false, error: "Gegenstelle antwortet nicht (Test)" });
    const lauf = async (t) => {
      logEvent("error", "sync.merge", "Zusammenführen fehlgeschlagen (Test)");
      logEvent("error", "sync.merge", "Zusammenführen fehlgeschlagen (Test)");
      return incidentUpdate(t);
    };
    const u1 = await lauf(t0);
    const k1 = incidentStufe(INC.items["err:sync.merge"], t0).k;
    const u2 = await lauf(t0 + 60e3); // zu früh: kein neuer Versuch
    const u3 = await lauf(t0 + 31 * 60e3); // zweiter Versuch, ohne Wirkung → jetzt Claude
    const u4 = await lauf(t0 + 62 * 60e3); // kein dritter Versuch
    const it = INC.items["err:sync.merge"];
    const al = await incidentAlarms(t0 + 62 * 60e3);
    const a = al.find((x) => x.art === "err");
    return { aufrufe, s1: u1.sent.length, k1, s2: u2.sent.length, s3: u3.sent.length, s4: u4.sent.length, versuche: it.reparaturen.length, ok: it.reparaturen.map((v) => v.ok), behoben: !!it.resolvedAt, zusammenhang: a ? a.auftrag.zusammenhang.join(" | ") : "" };
  });
  expect(r.s1).toBe(0); // erster Versuch läuft, Claude wartet
  expect(r.k1).toBe("reparatur");
  expect(r.s2).toBe(0);
  expect(r.s3).toBe(1);
  expect(r.s4).toBe(0);
  expect(r.aufrufe).toBe(2);
  expect(r.versuche).toBe(2);
  expect(r.ok).toEqual([false, false]);
  expect(r.behoben).toBe(false);
  expect(r.zusammenhang).toContain("Ausgeführte Reparaturverfahren: ohne Wirkung");
});

test("2.47 Wiederkehrend: nach zweimal bestätigter Behebung erneut aufgetreten → keine weitere Reparatur derselben Art, sondern Analyse und Meldung", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const it = { key: "err:storage.save", wiederkehrend: 2, reparaturen: [] };
    const sync = { key: "sync", reparaturen: [] };
    const render = { key: "err:render", reparaturen: [] };
    return { wk: incidentReparaturOffen(it), sync: incidentReparaturOffen(sync), render: incidentReparaturOffen(render) };
  });
  expect(r.wk).toBe(false);
  expect(r.sync).toBe(true);
  expect(r.render).toBe(false); // kein sicheres Verfahren → nicht „repariert“, sondern analysiert
});

test("2.47 KI-Analyse vor Claude: unbekannter Fehler → eigener KI-Worker (nur technische Angaben, Tagesgrenze 3), Ergebnis in Anzeige und Reparaturauftrag", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    S.tasks = [{ id: "p1", title: "Vertrag mit Musterfirma verlängern", prio: "hoch", area: "Finanzen", due: today(), done: false, updatedAt: 1 }];
    await save();
    const gesendet = [];
    kiReady = async () => true;
    kiCall = async (path, body) => (gesendet.push(JSON.stringify(body)), { text: "Wahrscheinlich ein Programmfehler beim Zeichnen einer Ansicht. Prüfschritt: App neu laden. Du musst nichts tun. Eine Code-Korrektur ist nötig." });
    const t0 = Date.now();
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden (Test)");
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden (Test)");
    const u = await incidentUpdate(t0);
    const it = INC.items["err:render"];
    const al = await incidentAlarms(t0);
    const a = al.find((x) => x.art === "err");
    // Tagesgrenze: weitere unbekannte Fehler am selben Tag → höchstens 3 KI-Analysen
    for (const c of ["js.error", "cycle", "csp", "kpi.reject"]) for (let i = 0; i < 3; i++) logEvent("error", c, "Fehler (Test) " + c);
    await incidentUpdate(t0 + 1000);
    for (const it2 of Object.values(INC.items)) if (!it2.ki) await incidentKiAnalyse(it2, t0 + 2000);
    document.getElementById("app").insertAdjacentHTML("beforeend", incidentHtml());
    return { s: u.sent.length, ki: it.ki && it.ki.text, z: a.auftrag.zusammenhang.join(" | "), anfragen: gesendet.length, privat: gesendet.some((b) => /Musterfirma|Vertrag/.test(b)), zahl: incidentZahlen().kiAnalysen };
  });
  expect(r.s).toBe(1); // ohne sicheres Reparaturverfahren: nach der KI-Analyse an Claude (Claude eingeschaltet)
  expect(r.ki).toContain("Programmfehler");
  expect(r.z).toContain("Analyse des eigenen KI-Workers");
  expect(r.anfragen).toBe(3);
  expect(r.privat).toBe(false);
  expect(r.zahl).toBeGreaterThanOrEqual(1);
  await expect(page.locator("#incList .inc-ki").first()).toContainText("Analyse des eigenen KI-Workers");
  expect(g.errors).toEqual([]);
});

test("2.47 Claude abschalten: keine Meldung, kein Auftrag an Claude, Postfach-Auftrag gesperrt; Reparatur und KI laufen weiter; wieder einschaltbar (Oberfläche)", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    const s = await claudeSchalten(true);
    kiReady = async () => true;
    kiCall = async () => ({ text: "Einschätzung (Test): Programmfehler, Korrektur im Code nötig." });
    const t0 = Date.now();
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden (Test)");
    logEvent("error", "render", "Ansicht konnte nicht gezeichnet werden (Test)");
    const u = await incidentUpdate(t0);
    const al = await incidentAlarms(t0);
    const p = await taskPublish({ get: async () => null, put: async () => ({}) });
    logEvent("error", "storage.save", "Speichern fehlgeschlagen (Test)");
    logEvent("error", "storage.save", "Speichern fehlgeschlagen (Test)");
    const u2 = await incidentUpdate(t0 + 1000);
    return { aus: s.aus, agent: s.agent, sent: u.sent.length, claudeAus: u.claudeAus, alarme: al.length, publish: p.ok, fehler: p.error, ki: !!INC.items["err:render"].ki, repariert: u2.repariert.length, protokoll: ACTIONS.some((a) => a.name === "claude.schalter" && /abgeschaltet/.test(a.detail)) };
  });
  expect(r.aus).toBe(true);
  expect(r.agent).toBe("nicht eingerichtet");
  expect(r.sent).toBe(0);
  expect(r.claudeAus).toBe(true);
  expect(r.alarme).toBe(0);
  expect(r.publish).toBe(false);
  expect(r.fehler).toContain("Claude-Anbindung abgeschaltet");
  expect(r.ki).toBe(true);
  expect(r.repariert).toBe(1);
  expect(r.protokoll).toBe(true);
  // Oberfläche: Mehr › Autonomie zeigt den Schalter; Einschalten wirkt sofort
  await page.evaluate(() => autonomySheet());
  await expect(page.locator("#claudeSchalter")).toContainText("abgeschaltet");
  await page.locator('#claudeSchalter [data-a="auClaude"]').click();
  await expect(page.locator("#claudeSchalter")).toContainText("an (Übergangslösung)");
  expect(await page.evaluate(() => claudeAbgeschaltet())).toBe(false);
  expect(g.errors).toEqual([]);
});

test("2.47 Speicher wirklich defekt: „storage.save“ – Reparatur zweimal ohne Wirkung (Speicherprüfung scheitert) → erst dann an Claude, mit beiden Versuchen im Auftrag", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const t0 = Date.now();
    // Speicherprüfung schlägt fehl (IndexedDB lehnt das Schreiben des Prüfwerts ab)
    const orig = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, k) {
      if (k === "probe-stoerung" || (v && v.k === "probe-stoerung")) throw new DOMException("voll", "QuotaExceededError");
      return orig.apply(this, arguments);
    };
    const lauf = async (t) => {
      logEvent("error", "storage.save", "QuotaExceededError (Test)");
      logEvent("error", "storage.save", "QuotaExceededError (Test)");
      return incidentUpdate(t);
    };
    const u1 = await lauf(t0);
    const u2 = await lauf(t0 + 31 * 60e3);
    IDBObjectStore.prototype.put = orig;
    const it = INC.items["err:storage.save"];
    const al = await incidentAlarms(t0 + 31 * 60e3);
    const a = al.find((x) => x.auftrag.fehlerkennung === "err:storage.save");
    return { s1: u1.sent.length, s2: u2.sent.length, ok: it.reparaturen.map((v) => v.ok), behoben: !!it.resolvedAt, z: a ? a.auftrag.zusammenhang.join(" | ") : "" };
  });
  expect(r.s1).toBe(0);
  expect(r.s2).toBe(1);
  expect(r.ok).toEqual([false, false]);
  expect(r.behoben).toBe(false);
  expect(r.z).toMatch(/Ausgeführte Reparaturverfahren: ohne Wirkung .*; ohne Wirkung/);
});
