// Version 2.42.0: keine Doppelübertragung der Zusammenfassung (Sperre in der App, Server erkennt gleiche Inhalte),
// gekennzeichneter Integrationstest als App-Auftrag, Anzeige der Selbstständigkeit (Kennzahlen getrennt nach Stufen,
// Geschäftserfolg getrennt), Benachrichtigungen nur sichtbar, wenn beim Agenten freigegeben. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { ready, freePort, agentAktuell } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const procs = [];
async function serve() {
  const port = await freePort();
  const p = spawn(process.execPath, ["tests/server.mjs"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
  procs.push(p);
  await expect.poll(async () => (await fetch(`http://127.0.0.1:${port}/`).catch(() => null))?.status ?? 0, { timeout: 10_000 }).toBe(200);
  return `http://127.0.0.1:${port}`;
}
test.afterEach(async () => {
  for (const p of procs.splice(0)) if (p.exitCode === null) await new Promise((r) => (p.once("exit", r), p.kill()));
});
async function open(page, base) {
  const external = [];
  page.on("request", (r) => !r.url().startsWith(base) && !/^(data|blob):/.test(r.url()) && external.push(r.url()));
  await page.context().route((u) => !u.href.startsWith(base), (r) => r.abort());
  await page.addInitScript((b) => ((window.VL_SYNC_URL = b), (window.VL_AGENT_URL = b + "/agent")), base);
  await page.goto(base + "/");
  await ready(page);
  page.errs = [];
  page.on("pageerror", (e) => page.errs.push(e.message));
  await page.evaluate(async (s) => ((S = s), migrate(), await save(), syncCreate()), v2State());
  const h = await page.evaluate(async () => hexOf("agent:" + (await syncCfg()).vid));
  await fetch(base + "/__agent-owner?add=" + h);
  return external;
}
const auftrag = (base, o) => fetch(base + "/__agent-auftrag", { method: "POST", body: JSON.stringify(o) }).then((r) => r.json());
const lesen = (base, id) => fetch(base + "/__agent-auftrag?id=" + id).then((r) => r.json());
const openAgent = async (page) => {
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="agent"]');
  await expect(page.locator("#agState")).toBeVisible();
  await agentAktuell(page);
};
const gruppe = async (page, id) => {
  const d = page.locator("#mg-" + id);
  await expect(d).toBeVisible();
  if (!(await d.evaluate((e) => e.open))) await d.locator(":scope > summary").click();
};

test("Zusammenfassung: doppeltes Tippen und gleichzeitige Erneuerung erzeugen nur eine Übertragung", async ({ page }) => {
  const base = await serve();
  const ext = await open(page, base);
  const zf = [];
  page.on("request", (r) => r.url().endsWith("/v1/agent/zusammenfassung") && zf.push(r.postData() || ""));
  // Antwort auf „speichern“ künstlich verzögern, damit ein zweites Tippen in die laufende Übertragung fällt
  await page.route("**/v1/agent/zusammenfassung", async (r) => {
    if (JSON.parse(r.request().postData() || "{}").aktion === "speichern") await new Promise((x) => setTimeout(x, 600));
    await r.fallback();
  });
  await openAgent(page);
  await gruppe(page, "agZusammen");
  await page.click('button[data-a="agZfFrei"]');
  await page.locator('#agZfFrage button[data-a="agZfJa"]').click();
  // während der Übertragung: Knopf gesperrt, weiteres Tippen und die automatische Erneuerung laufen ins Leere
  await page.evaluate(() => Promise.all([auftragAction("agZfJa"), auftragAction("agZfJetzt"), zfSenden(S, Date.now(), { erzwingen: true })]));
  await expect(page.locator("#sheet")).toContainText("Freigegeben und übertragen");
  expect(zf.filter((b) => b.includes('"speichern"')).length).toBe(1);
  // zwei gleichzeitige Aufrufe teilen sich eine Übertragung
  const [a, b] = await page.evaluate(() => Promise.all([zfSenden(S, Date.now(), { erzwingen: true }), zfSenden(S, Date.now(), { erzwingen: true })]));
  expect(a).toEqual(b);
  expect(zf.filter((x) => x.includes('"speichern"')).length).toBe(2);
  // Server erkennt den gleichen Inhalt: gleiche Prüfsumme, keine zweite Speicherung
  expect(a.unveraendert).toBe(true);
  const st = await page.evaluate(() => agentCall("zusammenfassung", { aktion: "status" }));
  expect(st.gespeichert.hash).toBe(a.hash);
  expect(ext).toEqual([]);
  expect(page.errs).toEqual([]);
});

test("Integrationstest als App-Auftrag: App bestätigt nur den Empfang, ändert keine Daten", async ({ page }) => {
  const base = await serve();
  await open(page, base);
  expect((await auftrag(base, { id: "f".repeat(32), art: "integrationstest", kontext: { test: true }, titel: "TEST – Integrationstest" })).ok).toBe(true);
  const vorher = await page.evaluate(() => JSON.stringify([S.tasks.length, S.memory.length]));
  await page.evaluate(() => agentRefresh());
  await expect.poll(async () => (await lesen(base, "f".repeat(32))).status).toBe("ausgefuehrt");
  expect((await lesen(base, "f".repeat(32))).ergebnis.app).toEqual({ ok: true, art: "integrationstest", anzahl: 0 });
  expect(await page.evaluate(() => JSON.stringify([S.tasks.length, S.memory.length]))).toBe(vorher);
  expect(page.errs).toEqual([]);
});

test("Selbstständigkeit und Benachrichtigungen: Kennzahlen getrennt angezeigt; Knopf nur bei Freigabe beim Agenten", async ({ page }) => {
  const base = await serve();
  await open(page, base);
  await page.evaluate(() => kvPut("auftrag-app-at", Date.now()));
  await openAgent(page);
  await gruppe(page, "agAuftraege");
  await expect(page.locator("#agAutonomie")).toBeVisible();
  await page.locator("#agAutonomie > summary").click();
  await expect(page.locator("#agAutonomie")).toContainText("selbst erledigt (ohne Routine)");
  await expect(page.locator("#agAutonomie")).toContainText("Geschäftlich (getrennt)");
  await expect(page.locator("#agAutonomie")).toContainText("keine freigegebene Zusammenfassung");
  await expect(page.locator("#agPush")).toHaveCount(0); // beim Agenten nicht freigegeben → kein Knopf
  // künstlich freigegeben (nur diese Seite): Knopf erscheint mit Erklärung
  // Antwort einmal über die App holen und dann fest ausliefern: route.fetch() baute eine zweite Verbindung vom
  // Testprozess zum Testserver auf, die unter WebKit gelegentlich mit ECONNRESET abbrach (CI, PR #68)
  const st = await page.evaluate(() => agentCall("status", {}));
  expect(st && st.ok !== false).toBe(true);
  await page.route("**/agent/v1/agent/status", (route) => route.fulfill({ status: 200, contentType: "application/json", json: { ...st, push: { bereit: true } } }));
  await page.click('#sheet button[data-a="close"]');
  await page.click('button[data-a="agent"]');
  await agentAktuell(page);
  await gruppe(page, "agAuftraege");
  await expect(page.locator("#agPush")).toBeVisible();
  // Je nach Browser-Technik: mit Push-Unterstützung Knopf + Hinweis; ohne (WebKit/Safari außerhalb des Home-Bildschirms) klarer Hinweis statt Knopf
  if (await page.evaluate(() => pushMoeglich())) {
    await expect(page.locator('#agPush button[data-a="agPushAn"]')).toBeVisible();
    await expect(page.locator("#agAuf")).toContainText("höchstens 3 am Tag, ohne Inhalte");
  } else {
    await expect(page.locator("#agPush")).toContainText("auf diesem Gerät nicht möglich (iPhone/iPad: App über den Home-Bildschirm öffnen)");
    await expect(page.locator('button[data-a="agPushAn"]')).toHaveCount(0);
  }
  // Push-Abo beim Agenten bleibt abgelehnt, solange der Agent es nicht freigibt (Server-Seite aus)
  expect((await page.evaluate(() => agentCall("push/abo", { abo: { endpoint: "https://web.push.apple.com/x" } }).catch((e) => e.status)))).toBe(423);
  expect(page.errs).toEqual([]);
});
