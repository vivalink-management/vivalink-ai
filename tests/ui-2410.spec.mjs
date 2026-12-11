// Version 2.41.0: gemeinsame Auftragswarteschlange in der App (Anzeige, Abbrechen, Ausführung von App-Aufträgen mit
// Rückmeldung nur als Status und Anzahl), Kopplung des Claude-Postfachs (nur Prüfsumme, nie das Token), Zusammenfassung v2
// als Vorschau (Übertragung serverseitig aus, Freigeben deaktiviert, Widerruf möglich), Einmal-Kennungen des Agenten im
// Postfach werden von der App ignoriert. Eigener Test-Server je Test (Agent-Logik wie der Worker), nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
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

test("App-Aufträge: App führt nur auf dem Gerät aus, meldet nur Status und Anzahl; App-Store-Beobachtung wird Einschätzung", async ({ page }) => {
  const base = await serve();
  const ext = await open(page, base);
  expect((await auftrag(base, { id: "a".repeat(32), art: "appstore_live", kontext: { version: "1.2" }, titel: "Kunden-App öffentlich im App Store" })).ok).toBe(true);
  expect((await auftrag(base, { id: "b".repeat(32), art: "ueberfaellige_aufgaben" })).ok).toBe(true);
  const bodies = [];
  page.on("request", (r) => r.url().endsWith("/v1/agent/auftraege") && bodies.push(r.postData() || ""));
  await page.evaluate(async () => {
    S.tasks.push({ id: "u1", title: "Vertraulicher Aufgabentitel Musterstadt", prio: "hoch", area: "App", due: addDays(today(), -3), done: false, updatedAt: 1 });
    await save();
    await agentRefresh();
  });
  await expect.poll(async () => (await lesen(base, "a".repeat(32))).status).toBe("ausgefuehrt");
  const a = await lesen(base, "a".repeat(32));
  expect(a.ergebnis.app).toEqual({ ok: true, art: "appstore_live", anzahl: 1 });
  const b = await lesen(base, "b".repeat(32));
  expect(b.status).toBe("ausgefuehrt");
  expect(b.ergebnis.app.anzahl).toBeGreaterThanOrEqual(1);
  // Rückmeldung enthält keine Unternehmensinhalte
  expect(bodies.join("\n")).not.toMatch(/Vertraulicher|Musterstadt/);
  // App-Store-Beobachtung als Einschätzung (nicht bestätigt), genau einmal
  const m = await page.evaluate(() => S.memory.filter((x) => !x.deleted && /Kunden-App im App Store/.test(x.title)).map((x) => ({ title: x.title, status: x.status })));
  expect(m).toEqual([{ title: "Kunden-App im App Store (Version 1.2)", status: "estimate" }]);
  // höchstens alle 30 Minuten: zweiter Abruf holt nichts
  const n = await page.evaluate(() => auftraegeAppAusfuehren());
  expect(n).toBe(0);
  expect(ext).toEqual([]);
  expect(page.errs).toEqual([]);
});

test("Agent-Ansicht: Aufträge mit Status und Abbrechen, Claude-Postfach koppeln (nur Prüfsumme), Zusammenfassung nur Vorschau", async ({ page }) => {
  const base = await serve();
  const ext = await open(page, base);
  expect((await auftrag(base, { id: "c".repeat(32), art: "ueberfaellige_aufgaben", titel: "Testauftrag Warteschlange" })).ok).toBe(true);
  const token = "d".repeat(64);
  await page.evaluate(async (t) => {
    await kvPut("task-config", { token: t });
    await kvPut("auftrag-app-at", Date.now()); // App-Ausführung ruht in diesem Test (Anzeige soll den offenen Auftrag zeigen)
  }, token);
  const bodies = [];
  page.on("request", (r) => r.url().includes("/v1/agent/") && bodies.push(r.postData() || ""));
  await openAgent(page);
  await gruppe(page, "agAuftraege");
  await expect(page.locator("#agAuf")).toContainText("Testauftrag Warteschlange");
  await expect(page.locator("#agAuf")).toContainText("nicht gekoppelt");
  // Claude-Postfach koppeln: übertragen wird nur sha256("vivalink-task:"+Token) gekürzt, nie das Token
  await page.click('button[data-a="agAufClaude"]');
  await expect(page.locator("#sheet")).toContainText("Claude-Postfach gekoppelt");
  const k40 = createHash("sha256").update("vivalink-task:" + token).digest("hex").slice(0, 40);
  expect(bodies.some((b) => b.includes(k40))).toBe(true);
  expect(bodies.join("\n")).not.toContain(token);
  await gruppe(page, "agAuftraege");
  await expect(page.locator("#agAuf")).toContainText("gekoppelt");
  // Abbrechen
  await page.locator('.agauf[data-id="' + "c".repeat(32) + '"] > summary').click();
  await page.click('button[data-a="agAufStop"][data-id="' + "c".repeat(32) + '"]');
  await expect(page.locator("#sheet")).toContainText("Auftrag abgebrochen");
  expect((await lesen(base, "c".repeat(32))).status).toBe("abgebrochen");
  // Zusammenfassung: Vorschau, Feldliste, Freigeben deaktiviert; Widerruf funktioniert
  await gruppe(page, "agZusammen");
  await expect(page.locator("#agZf")).toContainText("Übertragung ausgeschaltet");
  await expect(page.locator("#agZf")).toContainText("Phase:");
  await expect(page.locator('#agZf button[data-a="agZfFrei"]')).toBeDisabled();
  expect(bodies.join("\n")).not.toMatch(/"speichern"|"freigeben"/);
  await page.click('button[data-a="agZfWiderruf"]');
  await expect(page.locator("#sheet")).toContainText("Widerrufen");
  await gruppe(page, "agZusammen");
  await expect(page.locator("#agZf")).toContainText("Epoche 1");
  expect(ext).toEqual([]);
  expect(page.errs).toEqual([]);
});

test("Postfach: Einmal-Kennungen des Agenten (Claude-Kanal) werden von der App ignoriert, nicht als Lauf gezählt", async ({ page }) => {
  const base = await serve();
  await open(page, base);
  const r = await page.evaluate(async () => {
    await kvPut("task-config", { token: "e".repeat(64) });
    const body = JSON.stringify({ format: "vivalink-task-result", version: 3, entries: [{ id: "n1", at: new Date().toISOString(), heartbeat: { kind: "agent", ok: true, summary: "nonce:" + "f".repeat(32) } }] });
    const api = { get: async () => ({ version: 1, body }), put: async () => ({ version: 2 }), del: async () => {} };
    const vorher = JSON.stringify(S.memory.length) + "|" + (S.taskRuns || []).length;
    const x = await taskFetch(api);
    return { x, vorher, nachher: JSON.stringify(S.memory.length) + "|" + (S.taskRuns || []).length };
  });
  expect(r.x.ok).toBe(true);
  expect(r.nachher).toBe(r.vorher);
  expect(r.x.heartbeats || 0).toBe(0);
  expect(page.errs).toEqual([]);
});
