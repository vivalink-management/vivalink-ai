// KI-Gegenstelle (vorbereitet, nicht bereitgestellt) und App-Anbindung – mit einer Attrappe statt Workers AI.
// Prüft Zugang nur für gekoppelte Geräte, Tagesbudget unter dem kostenlosen Kontingent, Grenzen, Datenfreigaben,
// Ausweichen auf den lokalen Assistenten. Nichts wird an einen echten KI-Dienst gesendet.
import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { handleKi, BUDGET, KI_MODEL, KI_MODELS, STT_MODEL, KI_VERSION, estimateChat, parseOwners } from "../server/ki-core.mjs";
import { readFileSync } from "node:fs";
import { seed, state } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const VID = "0123456789abcdef0123456789abcdef",
  TOK = "ab".repeat(32);
const sha = (s) => createHash("sha256").update(s).digest("hex");
function memStore() {
  const m = new Map();
  return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, o) => void m.set(k, JSON.stringify(o)), del: async (k) => void m.delete(k) };
}
// Streng wie Workers AI (Live-Diagnose 27.11.2026): Assistenten-Nachrichten mit „tool_calls“ bzw. leerem Inhalt lehnt
// das Modell mit einem Eingabefehler ab – genau das führte in App 2.11.0 zur Meldung „KI nicht erreichbar (503)“.
export function validateAiInput(input) {
  if (!Array.isArray(input.messages) || !input.messages.length) throw new Error("AiError: 5006: Input validation failed: messages");
  for (const m of input.messages) {
    const extra = Object.keys(m).filter((k) => !["role", "content", "name"].includes(k));
    if (extra.length || !["system", "user", "assistant", "tool"].includes(m.role) || typeof m.content !== "string" || (m.role === "assistant" && !m.content))
      throw new Error("AiError: 5006: Input validation failed: messages");
  }
}
function fakeAi(script) {
  const calls = [];
  return {
    calls,
    async run(model, input) {
      calls.push({ model, input: JSON.parse(JSON.stringify(input)) });
      if (input.messages) validateAiInput(input);
      const s = script.shift();
      if (s instanceof Error) throw s;
      return typeof s === "function" ? s(input) : s;
    },
  };
}
const req = (body, auth = "Bearer " + TOK, path = "/v1/ki/chat") => ({ method: "POST", path, auth, body: JSON.stringify(body) });
const msgs = [{ role: "user", content: "Wie läuft Vivalink?" }];

test("Gegenstelle: nur gekoppelte Geräte, Budget unter dem kostenlosen Kontingent, Grenzen, keine Inhalte gespeichert", async ({}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "Serverlogik einmal prüfen");
  const store = memStore();
  await store.put("v:" + VID, { th: sha(TOK), version: 3 });
  let ai = fakeAi([{ response: "Hallo", usage: { prompt_tokens: 1000, completion_tokens: 100 } }]);
  // ohne/mit falschem Zugang, gesperrter Tresor, falscher Pfad
  for (const [r, st] of [
    [req({ vault: VID, messages: msgs }, ""), 401],
    [req({ vault: VID, messages: msgs }, "Bearer " + "cd".repeat(32)), 401],
    [req({ vault: "x", messages: msgs }), 401],
    [{ ...req({ vault: VID, messages: msgs }), path: "/v1/vault/" + VID }, 404],
    [{ ...req({ vault: VID, messages: msgs }), method: "GET" }, 404],
  ])
    expect((await handleKi(r, { ai, store })).status).toBe(st);
  expect(ai.calls.length).toBe(0);
  // gültig
  let r = await handleKi(req({ vault: VID, messages: msgs, tools: [] }), { ai, store });
  expect(r.status).toBe(200);
  const j = JSON.parse(r.body);
  expect(j.text).toBe("Hallo");
  expect(j.usage.neurons).toBe(Math.ceil(1000 * 0.026668 + 100 * 0.204805));
  expect(ai.calls[0]).toMatchObject({ model: KI_MODEL, input: { max_tokens: 800, temperature: 0.3 } });
  // gespeichert werden nur Zähler – keine Inhalte
  expect([...store.m.keys()].filter((k) => !k.startsWith("v:")).every((k) => /^ki:(tag|std):/.test(k))).toBe(true);
  expect([...store.m.values()].join("")).not.toContain("Vivalink");
  // Tagesbudget: Anfrage, die das Budget überschreiten würde, wird VOR dem Aufruf abgelehnt
  const day = new Date().toISOString().slice(0, 10);
  await store.put("ki:tag:" + day, { neurons: BUDGET - 50 });
  ai = fakeAi([{ response: "sollte nicht kommen" }]);
  r = await handleKi(req({ vault: VID, messages: msgs }), { ai, store });
  expect([r.status, JSON.parse(r.body).error]).toEqual([429, "budget"]);
  expect(ai.calls.length).toBe(0);
  expect(BUDGET).toBeLessThan(10000);
  await store.put("ki:tag:" + day, { neurons: 0 });
  // Grenzen: zu viele/zu lange Nachrichten, falsche Rollen, unpassende Werkzeuge, zu großer Körper
  for (const b of [{ messages: Array(41).fill(msgs[0]) }, { messages: [{ role: "user", content: "x".repeat(8001) }] }, { messages: [{ role: "admin", content: "x" }] }, { messages: msgs, tools: [{ type: "function", function: { name: "Böse Funktion!" } }].concat(Array(25).fill({})) }])
    expect((await handleKi(req({ vault: VID, ...b }), { ai, store })).status, JSON.stringify(b).slice(0, 60)).toBe(400);
  expect((await handleKi({ ...req({ vault: VID, messages: msgs }), body: "x".repeat(3_000_001) }, { ai, store })).status).toBe(413);
  // Fehler des KI-Dienstes → 503 ohne Einzelheiten
  ai = fakeAi([new Error("interner Fehler mit Geheimnis xyz")]);
  r = await handleKi(req({ vault: VID, messages: msgs }), { ai, store });
  expect([r.status, r.body]).toEqual([503, '{"error":"unavailable","code":"modell_fehler"}']); // nur grober Code, kein Inhalt
  // Werkzeugaufrufe als Zeichenkette werden sicher gelesen
  ai = fakeAi([{ response: "", tool_calls: [{ name: "kennzahlen", arguments: "{}" }, { name: "x", arguments: "kaputt{" }] }]);
  r = await handleKi(req({ vault: VID, messages: msgs }), { ai, store });
  expect(JSON.parse(r.body).tool_calls).toEqual([{ name: "kennzahlen", arguments: {} }, { name: "x", arguments: {} }]);
  // Gerätelimit je Stunde
  const hk = [...store.m.keys()].find((k) => k.startsWith("ki:std:"));
  await store.put(hk, { n: 120 });
  expect((await handleKi(req({ vault: VID, messages: msgs }), { ai: fakeAi([{ response: "x" }]), store })).status).toBe(429);
  // Spracherkennung
  await store.put(hk, { n: 0 });
  ai = fakeAi([{ text: "Wie läuft Vivalink" }]);
  r = await handleKi(req({ vault: VID, audio: Buffer.from("x".repeat(3000)).toString("base64"), type: "audio/mp4" }, undefined, "/v1/ki/stt"), { ai, store });
  expect([r.status, JSON.parse(r.body).text]).toEqual([200, "Wie läuft Vivalink"]);
  expect(ai.calls[0]).toMatchObject({ model: STT_MODEL, input: { language: "de" } });
  expect((await handleKi(req({ vault: VID, audio: "<script>" }, undefined, "/v1/ki/stt"), { ai, store })).status).toBe(400);
});

test("Gegenstelle (ab 02.12.2026): nur der Tresor des Gründers – fremde, gültige Tresore und fehlende Zuordnung werden abgewiesen, ohne KI-Aufruf und ohne Verbrauch", async () => {
  const store = memStore();
  const OTHER = "fedcba9876543210fedcba9876543210",
    OTOK = "cd".repeat(32);
  await store.put("v:" + VID, { th: sha(TOK), version: 3 });
  await store.put("v:" + OTHER, { th: sha(OTOK), version: 1 }); // jeder kann einen eigenen Tresor anlegen
  const own = [sha("agent:" + VID)];
  const ai = fakeAi([{ response: "Hallo", usage: { prompt_tokens: 100, completion_tokens: 10 } }, { text: "Hallo Welt" }]);
  const other = (path = "/v1/ki/chat", body = { messages: msgs }) => handleKi({ ...req({ vault: OTHER, ...body }, "Bearer " + OTOK, path), client: "7.7.7.7" }, { ai, store, owners: own });
  // fremder Tresor: Chat und Spracherkennung 403, kein Modellaufruf, kein Budget verbraucht
  for (const r of [await other(), await other("/v1/ki/stt", { audio: Buffer.from("x".repeat(3000)).toString("base64"), type: "audio/mp4" })]) {
    expect(r.status).toBe(403);
    expect(JSON.parse(r.body)).toEqual({ error: "fremder Speicher" });
  }
  expect(ai.calls.length).toBe(0);
  expect([...store.m.keys()].some((k) => k.startsWith("ki:tag:"))).toBe(false);
  // eigener Tresor: unverändert nutzbar (Chat und Spracherkennung)
  expect((await handleKi(req({ vault: VID, messages: msgs, tools: [] }), { ai, store, owners: own })).status).toBe(200);
  expect((await handleKi(req({ vault: VID, audio: Buffer.from("x".repeat(3000)).toString("base64"), type: "audio/mp4" }, undefined, "/v1/ki/stt"), { ai, store, owners: own })).status).toBe(200);
  // keine Zuordnung (leere Liste) → niemand
  const r0 = await handleKi(req({ vault: VID, messages: msgs }), { ai, store, owners: [] });
  expect(r0.status).toBe(403);
  expect(JSON.parse(r0.body)).toEqual({ error: "nicht zugeordnet" });
  // wiederholte Fehlversuche eines Fremden werden begrenzt (wie falsche Zugänge)
  for (let i = 0; i < 40; i++) await other();
  expect((await other()).status).toBe(429);
  // Prüfsummen aus dem Secret: Komma-Liste, ungültige Einträge ignoriert
  expect(parseOwners(" " + own[0] + ",kaputt, ," + "a".repeat(64))).toEqual([own[0], "a".repeat(64)]);
  expect(parseOwners(undefined)).toEqual([]);
  // Der Worker übergibt die Eigentümer immer (leer → abgelehnt), nie „ohne Prüfung“
  const w = readFileSync(new URL("../server/ki-worker.js", import.meta.url), "utf8");
  expect(w).toMatch(/owners: parseOwners\(env\.KI_OWNER\)/);
});

test("App mit KI-Modell (Attrappe): Werkzeuge liefern nur freigegebene Daten, vertrauliches nie, Aufträge bleiben unter der Freigabelogik, Ausweichen auf lokal", async ({ page }) => {
  const store = memStore();
  await store.put("v:" + VID, { th: sha(TOK), version: 1 });
  const sent = [];
  let ai;
  await page.addInitScript(() => (window.VL_KI_URL = "http://127.0.0.1:4173/ki-test"));
  await page.route("**/ki-test/**", async (route) => {
    const r = route.request();
    sent.push(r.postData());
    const out = await handleKi({ method: r.method(), path: new URL(r.url()).pathname.replace("/ki-test", ""), auth: await r.headerValue("authorization"), body: r.postData() }, { ai, store, owners: [sha("agent:" + VID)] }); // wie der echte Worker: nur dieser Tresor (KI_OWNER)
    await route.fulfill({ status: out.status, headers: out.headers, body: out.body });
  });
  await page.clock.setFixedTime(new Date("2026-03-10T09:00:00"));
  await seed(page, { state: v2State(), "sync-config": { vid: VID, token: TOK, mk: "x", kv: 1, version: 1, devices: {} }, "ki-config": { on: true, freigaben: { kennzahlen: true } } });
  ai = fakeAi([
    { response: "", tool_calls: [{ name: "kennzahlen", arguments: {} }, { name: "gedaechtnis", arguments: { stichwort: "Testnotiz" } }, { name: "aufgabe_anlegen", arguments: { titel: "Einladungstext verbessern", frist: "2026-03-13" } }] },
    { response: "Die Registrierungen steigen leicht. Empfehlung: Einladungstext verbessern.", usage: { prompt_tokens: 800, completion_tokens: 60 } },
  ]);
  await page.click('nav button[data-id="ai"]');
  await expect(page.locator("#kiEngine")).toContainText("KI-Modell eingeschaltet");
  await page.click('button[data-a="chatNew"]');
  await page.fill("#chatIn", "Wie läuft Vivalink und was sollten wir tun?");
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => page.evaluate(() => S.chatMsgs.length)).toBe(2);
  await expect(page.locator(".msg.ai .bub").last()).toContainText("Die Registrierungen steigen leicht");
  await expect(page.locator(".msg.ai .bub").last()).toContainText("An die KI übermittelt: Kennzahlen und Befunde");
  // zweiter Aufruf enthält die Werkzeugergebnisse: Kennzahlen (freigegeben), Gedächtnis „nicht freigegeben“
  // (als Klartext-Nachricht, nicht als „tool_calls“/role „tool“ – die lehnt Workers AI ab)
  const second = JSON.parse(sent[1]);
  expect(second.messages.some((m) => m.role === "tool" || "tool_calls" in m)).toBe(false);
  const res = second.messages.at(-1);
  expect(res.role).toBe("user");
  // ab 2.13.1: mit Zeitraum, Quelle, Stand und Aktualität; die Testwerte sind zum festen Testdatum alt → „VERALTET“, Annahme
  expect(res.content).toMatch(/### kennzahlen\n[^#]*\[Annahme\] Neue Registrierungen pro Woche: 9 · Zeitraum: laut Eingabe · Quelle: eigene Eingabe · Stand [^(]*\(VERALTET/);
  expect(res.content).toContain("### gedaechtnis\nnicht freigegeben: Gedächtnis (ohne private Einträge)");
  expect(ai.calls.length).toBe(2); // beide Aufrufe vom (strengen) Modell angenommen
  expect(sent.join("")).not.toContain("kontakt@example.invalid"); // vertraulicher Eintrag nie übertragen
  expect(sent.join("")).not.toContain("Testnotiz\\u0000");
  // Das Modell wollte eine Aufgabe anlegen – die Frage war aber kein Auftrag (ab 2.12): nur Vorschlag, nichts angelegt;
  // das Auftrags-Werkzeug wurde bei der Frage gar nicht angeboten
  let s = await state(page);
  expect(s.tasks.find((t) => t.title === "Einladungstext verbessern")).toBeUndefined();
  expect(s.chatMsgs.at(-1).actions[0]).toMatchObject({ type: "task.add", status: "vorschlag" });
  expect(ai.calls.every((c) => !(c.input.tools || []).some((t) => t.function.name === "aufgabe_anlegen"))).toBe(true);
  // durch Tippen ausgeführt – über dieselbe Freigabelogik, mit Rückgängig
  await page.locator(".msg.ai .bub").last().locator('button[data-a="chatAct"]').click();
  await expect(page.locator(".msg.ai .bub").last().locator(".ca")).toContainText("✅ erledigt");
  s = await state(page);
  expect(s.tasks.find((t) => t.title === "Einladungstext verbessern")).toMatchObject({ due: "2026-03-13", src: "chat" });
  expect(s.chatMsgs.at(-1).engine).toBe("ki");
  // Riskantes erreicht die KI gar nicht
  const n = sent.length;
  await page.fill("#chatIn", "Veröffentliche den Beitrag jetzt");
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => page.evaluate(() => S.chatMsgs.length)).toBe(4);
  expect(sent.length).toBe(n);
  // KI-Dienst gestört → Antwort vom lokalen Assistenten mit Hinweis
  ai = fakeAi([new Error("down")]);
  await page.fill("#chatIn", "Welche Aufgaben sind offen?");
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => page.evaluate(() => S.chatMsgs.length)).toBe(6);
  await expect(page.locator(".msg.ai .bub").last()).toContainText("KI nicht verfügbar");
  await expect(page.locator(".msg.ai .bub").last()).toContainText("Offene Aufgaben");
  // Tageskontingent erreicht → verständlicher Hinweis, lokale Antwort
  await store.put("ki:tag:" + new Date().toISOString().slice(0, 10), { neurons: BUDGET });
  ai = fakeAi([{ response: "x" }]);
  await page.fill("#chatIn", "Welche Aufgaben sind diese Woche offen?"); // andere Frage (dieselbe sofort wieder = Doppelversand, eigener Test)
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => page.evaluate(() => S.chatMsgs.length)).toBe(8);
  await expect(page.locator(".msg.ai .bub").last()).toContainText("Tageskontingent der kostenlosen KI erreicht");
  expect(ai.calls.length).toBe(0);
});

test("Gegenstelle: gleichzeitige Anfragen überschreiten das Budget nicht, Ausweichmodell bei außer Betrieb/kostenpflichtig, Fehlversuche begrenzt, Status ohne Daten", async ({}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "Serverlogik einmal prüfen");
  const store = memStore();
  await store.put("v:" + VID, { th: sha(TOK), version: 1 });
  const day = new Date().toISOString().slice(0, 10);
  // 1) 30 gleichzeitige Anfragen kurz vor dem Budget: die Vorab-Buchung lässt nie mehr als das Budget zu
  await store.put("ki:tag:" + day, { neurons: BUDGET - 1500 });
  let n = 0;
  const slow = { run: async () => (n++, await new Promise((r) => setTimeout(r, 20)), { response: "ok" }) };
  const res = await Promise.all(Array.from({ length: 30 }, () => handleKi(req({ vault: VID, messages: msgs }), { ai: slow, store })));
  const ok = res.filter((r) => r.status === 200).length;
  expect(ok).toBe(n);
  expect(ok).toBeLessThan(30);
  expect((await store.get("ki:tag:" + day)).neurons).toBeLessThanOrEqual(BUDGET);
  await store.put("ki:tag:" + day, { neurons: 0 });
  // 2) erstes Modell außer Betrieb (410/5028) → zweites Modell; vorsichtige Schätzung für Modelle ohne bekannten Preis
  const calls = [];
  const ai = {
    run: async (m) => {
      calls.push(m);
      if (m === KI_MODELS[0]) throw new Error("AiError: model deprecated (5028) 410");
      return { response: "vom Ausweichmodell", usage: { prompt_tokens: 100, completion_tokens: 10 } };
    },
  };
  let r = await handleKi(req({ vault: VID, messages: msgs }), { ai, store });
  expect(JSON.parse(r.body)).toMatchObject({ text: "vom Ausweichmodell", model: KI_MODELS[1] });
  expect(calls).toEqual(KI_MODELS);
  expect(estimateChat(msgs, [], "@cf/unbekannt/modell")).toBeGreaterThan(estimateChat(msgs, [], KI_MODELS[0]));
  // anderer Fehler → kein Ausweichen, 503 ohne Einzelheiten
  const calls2 = [];
  r = await handleKi(req({ vault: VID, messages: msgs }), { ai: { run: async (m) => (calls2.push(m), Promise.reject(new Error("Netzwerk"))) }, store });
  expect([r.status, calls2.length]).toEqual([503, 1]);
  // alle Modelle nicht verfügbar → 503, Budget zurückgebucht
  const before = (await store.get("ki:tag:" + day)).neurons;
  r = await handleKi(req({ vault: VID, messages: msgs }), { ai: { run: async () => Promise.reject(new Error("403 (5035) requires Workers Paid")) }, store });
  expect(r.status).toBe(503);
  expect((await store.get("ki:tag:" + day)).neurons).toBe(before);
  // 3) Fehlversuche je Absender begrenzt (auch mit richtigem Zugang danach gesperrt, bis die Frist abläuft)
  for (let i = 0; i < 30; i++) await handleKi({ ...req({ vault: VID, messages: msgs }, "Bearer " + "cd".repeat(32)), client: "203.0.113.9" }, { ai, store });
  r = await handleKi({ ...req({ vault: VID, messages: msgs }), client: "203.0.113.9" }, { ai, store });
  expect(r.status).toBe(429);
  r = await handleKi({ ...req({ vault: VID, messages: msgs }), client: "198.51.100.7" }, { ai, store });
  expect(r.status).toBe(200); // anderer Absender nicht betroffen
  // 4) Status: ohne Zugang, ohne Daten, ohne KI-Aufruf
  const c0 = calls.length;
  r = await handleKi({ method: "GET", path: "/v1/ki/status" }, { ai, store });
  expect(JSON.parse(r.body)).toEqual({ ok: true, service: "vivalink-ki", budget: BUDGET, version: KI_VERSION, agentModus: false, korrektur: false }); // ab 1.3.0 zusätzlich: Korrekturzugang (aus); ab 1.1.0: Version und Agent-Modus, weiterhin ohne Daten
  expect(calls.length).toBe(c0);
});

test("Datensparsam: frühere Antworten des lokalen Assistenten (mit App-Daten) gehen nicht an das KI-Modell", async ({ page }) => {
  const store = memStore();
  await store.put("v:" + VID, { th: sha(TOK), version: 1 });
  const sent = [];
  let kiOn = false;
  await page.addInitScript(() => (window.VL_KI_URL = "http://127.0.0.1:4173/ki-test"));
  await page.route("**/ki-test/**", async (route) => {
    const r = route.request();
    sent.push(r.postData());
    const out = await handleKi({ method: r.method(), path: new URL(r.url()).pathname.replace("/ki-test", ""), auth: await r.headerValue("authorization"), body: r.postData() }, { ai: { run: async () => ({ response: "KI-Antwort" }) }, store });
    await route.fulfill({ status: out.status, headers: out.headers, body: out.body });
  });
  await page.clock.setFixedTime(new Date("2026-03-10T09:00:00"));
  await seed(page, { state: v2State(), "sync-config": { vid: VID, token: TOK, mk: "x", kv: 1, version: 1, devices: {} }, "ki-config": { on: false, freigaben: {} } });
  // zuerst lokal (KI aus): Antwort enthält App-Daten
  await page.click('nav button[data-id="ai"]');
  await page.click('button[data-a="chatNew"]');
  await page.fill("#chatIn", "Was weißt du über Testentscheidung?");
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => page.evaluate(() => S.chatMsgs.length)).toBe(2);
  await expect(page.locator(".msg.ai .bub").last()).toContainText("Testentscheidung Gamma");
  // dann KI einschalten (ohne Datenfreigaben) und nachfragen
  await page.evaluate(() => kvPut("ki-config", { on: true, freigaben: {} }));
  await page.fill("#chatIn", "Und was bedeutet das?");
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => page.evaluate(() => S.chatMsgs.length)).toBe(4);
  const body = JSON.parse(sent[0]);
  const all = JSON.stringify(body.messages);
  expect(all).toContain("Was weißt du über Testentscheidung?"); // die eigene Frage
  expect(all).toContain("Antwort des lokalen Assistenten mit App-Daten – nicht übermittelt");
  expect(all).not.toContain("Gamma");
  expect(all).not.toContain("Testinhalt");
});

// Ursache der Meldung „KI nicht erreichbar (503)“ in 2.11.0 (Live-Diagnose 27.11.2026): Der zweite Schritt sendete
// Werkzeugergebnisse als „tool_calls“ + role „tool“; Workers AI lehnte das ab. Der Worker wandelt diese Form jetzt um,
// damit auch die veröffentlichte App 2.11.0 funktioniert, und meldet Fehler mit einem groben Code.
test("Gegenstelle: Werkzeugrunde im Format von App 2.11.0 wird angenommen; Eingabefehler ohne Verbrauch und mit Code", async ({}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "Serverlogik einmal prüfen");
  const store = memStore();
  await store.put("v:" + VID, { th: sha(TOK), version: 1 });
  const day = new Date().toISOString().slice(0, 10);
  const tools = [{ type: "function", function: { name: "kennzahlen", description: "x", parameters: { type: "object", properties: {} } } }];
  const alt = [
    { role: "system", content: "Du bist der Assistent." },
    { role: "user", content: "Wie entwickelt sich Vivalink aktuell? Wie viele echte Nutzer haben wir?" },
    { role: "assistant", content: "", tool_calls: [{ name: "kennzahlen", arguments: {} }] },
    { role: "tool", name: "kennzahlen", content: "[Fakt] Echte Nutzer: 0 (künstliche Testzahl)" },
  ];
  // Nachweis, dass die strenge Attrappe die alte Form wie Workers AI ablehnt
  expect(() => validateAiInput({ messages: alt })).toThrow(/5006/);
  const ai = fakeAi([{ response: "Derzeit 0 echte Nutzer.", usage: { prompt_tokens: 300, completion_tokens: 20 } }]);
  let r = await handleKi(req({ vault: VID, messages: alt, tools }), { ai, store });
  expect(r.status).toBe(200);
  expect(JSON.parse(r.body).text).toBe("Derzeit 0 echte Nutzer.");
  const got = ai.calls[0].input;
  expect(got.messages.some((m) => m.role === "tool" || "tool_calls" in m)).toBe(false);
  expect(got.messages.at(-1)).toMatchObject({ role: "user" });
  expect(got.messages.at(-1).content).toContain("### kennzahlen\n[Fakt] Echte Nutzer: 0");
  expect(got.messages[2]).toEqual({ role: "assistant", content: "(Werkzeuge aufgerufen: kennzahlen)" });
  expect(got.tools).toBeUndefined(); // nach Werkzeugergebnissen soll das Modell antworten, nicht erneut Werkzeuge aufrufen
  // mehrere Werkzeugergebnisse werden zu einer Nachricht zusammengefasst
  const multi = [...alt.slice(0, 2), { role: "assistant", content: "", tool_calls: [{ name: "a" }, { name: "b" }] }, { role: "tool", name: "a", content: "1" }, { role: "tool", name: "b", content: "2" }];
  const ai2 = fakeAi([{ response: "ok" }]);
  expect((await handleKi(req({ vault: VID, messages: multi }), { ai: ai2, store })).status).toBe(200);
  expect(ai2.calls[0].input.messages.filter((m) => m.role === "user").at(-1).content).toMatch(/### a\n1\n\n### b\n2/);
  // Eingabe vom Modell abgelehnt → 503 mit Code „modell_eingabe“, kein Ausweichen, nichts vom Budget verbraucht
  const before = (await store.get("ki:tag:" + day)).neurons;
  const seen = [];
  r = await handleKi(req({ vault: VID, messages: msgs }), { ai: { run: async (m) => (seen.push(m), Promise.reject(new Error("AiError: 5006: Input validation failed: geheimer Inhalt"))) }, store });
  expect([r.status, JSON.parse(r.body)]).toEqual([503, { error: "unavailable", code: "modell_eingabe" }]);
  expect(r.body).not.toContain("geheim");
  expect(seen.length).toBe(1);
  expect((await store.get("ki:tag:" + day)).neurons).toBe(before);
  // alle Modelle nicht verfügbar → eigener Code
  r = await handleKi(req({ vault: VID, messages: msgs }), { ai: { run: async () => Promise.reject(new Error("403 (5035)")) }, store });
  expect(JSON.parse(r.body)).toEqual({ error: "unavailable", code: "modell_nicht_verfuegbar" });
});

test("App: ruft das Modell immer wieder Werkzeuge auf, kommt im letzten Schritt ohne Werkzeuge trotzdem eine Antwort; Fehlercode wird verständlich angezeigt", async ({ page }) => {
  const store = memStore();
  await store.put("v:" + VID, { th: sha(TOK), version: 1 });
  const sent = [];
  let ai;
  await page.addInitScript(() => (window.VL_KI_URL = "http://127.0.0.1:4173/ki-test"));
  await page.route("**/ki-test/**", async (route) => {
    const r = route.request();
    sent.push(JSON.parse(r.postData()));
    const out = await handleKi({ method: r.method(), path: new URL(r.url()).pathname.replace("/ki-test", ""), auth: await r.headerValue("authorization"), body: r.postData() }, { ai, store, owners: [sha("agent:" + VID)] }); // wie der echte Worker: nur dieser Tresor (KI_OWNER)
    await route.fulfill({ status: out.status, headers: out.headers, body: out.body });
  });
  await page.clock.setFixedTime(new Date("2026-03-10T09:00:00"));
  await seed(page, { state: v2State(), "sync-config": { vid: VID, token: TOK, mk: "x", kv: 1, version: 1, devices: {} }, "ki-config": { on: true, freigaben: { kennzahlen: true } } });
  // wie live beobachtet: Llama ruft mit angebotenen Werkzeugen erneut Werkzeuge auf
  const again = (input) => (input.tools ? { response: "", tool_calls: [{ name: "kennzahlen", arguments: {} }] } : { response: "Antwort aus den Kennzahlen (künstliche Testdaten)." });
  ai = fakeAi([again, again, again]);
  await page.click('nav button[data-id="ai"]');
  await page.click('button[data-a="chatNew"]');
  await page.fill("#chatIn", "Wie entwickelt sich Vivalink aktuell?");
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => page.evaluate(() => S.chatMsgs.length)).toBe(2);
  await expect(page.locator(".msg.ai .bub").last()).toContainText("Antwort aus den Kennzahlen");
  await expect(page.locator(".msg.ai .bub").last()).not.toContainText("KI nicht verfügbar");
  expect(sent.length).toBe(3);
  expect(sent.map((b) => Array.isArray(b.tools) && b.tools.length > 0)).toEqual([true, true, false]);
  for (const b of sent) expect(b.messages.some((m) => m.role === "tool" || "tool_calls" in m)).toBe(false);
  expect(await page.evaluate(() => S.chatMsgs.at(-1).engine)).toBe("ki");
  // Eingabefehler des Modells → lokale Antwort mit verständlichem Hinweis samt Code (statt nur „503“)
  ai = fakeAi([new Error("AiError: 5006: Input validation failed")]);
  await page.fill("#chatIn", "Welche Aufgaben sind offen?");
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => page.evaluate(() => S.chatMsgs.length)).toBe(4);
  await expect(page.locator(".msg.ai .bub").last()).toContainText("KI-Dienst meldet einen Fehler (modell_eingabe)");
  await expect(page.locator(".msg.ai .bub").last()).toContainText("Offene Aufgaben");
});
