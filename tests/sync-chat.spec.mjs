// KI-Chat über die Synchronisierung iPhone ↔ iPad (ab 2.17): keine Scheinkonflikte, keine verfälschten Auftragszustände,
// eindeutige Änderungen verlustfrei zusammengeführt, echte Widersprüche verständlich angezeigt, bestehende Konflikte aus
// früheren Versionen automatisch aufgelöst. Nur künstliche Daten, lokaler Test-Server (Ende-zu-Ende verschlüsselt).
import { test, expect } from "@playwright/test";
import { ready, state, nav } from "./helpers.mjs";
import { v1State } from "./fixtures.mjs";

const BASE = "http://127.0.0.1:4173";
async function device(browser, name) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), BASE);
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(name + ": " + e.message));
  await p.goto("/");
  await ready(p);
  return p;
}
const syncNow = (p) => p.evaluate(() => syncOnce());
async function pairDevices(a, b) {
  const code = await a.evaluate(async () => (await pairStart()).code);
  const jb = await b.evaluate((c) => pairJoin(c), code);
  const ca = await a.evaluate(() => pairCheckA());
  expect(ca.sas).toBe(jb.sas);
  expect((await a.evaluate(() => pairApprove())).ok).toBe(true);
  return b.evaluate(() => pairCheckB());
}
async function twoDevices(browser) {
  const a = await device(browser, "iPhone");
  await a.evaluate(async (s) => {
    S = s;
    migrate();
    await save();
    return syncCreate();
  }, v1State());
  const b = await device(browser, "iPad");
  expect(await pairDevices(a, b)).toMatchObject({ state: "done", ok: true });
  return { a, b };
}
const open = (p) => p.evaluate(() => S.conflicts.filter((c) => !c.resolved).map((c) => c.coll + ":" + c.ref));
const acts = (p) => p.evaluate(() => Object.fromEntries(S.chatMsgs.flatMap((m) => (m.actions || []).map((x) => [x.title, x.status + (x.key ? "+key" : "")]))));

test("Wechselnde Nutzung auf iPhone und iPad: keine Scheinkonflikte, Auftragszustände und Maßnahmen bleiben unverfälscht, beide Geräte gleich", async ({ browser }) => {
  const { a, b } = await twoDevices(browser);
  // iPhone: neuer Chat wird leer synchronisiert, danach erste Nachricht (automatischer Titel) und ein Vorschlag
  const cid = await a.evaluate(async () => {
    const c = newChat();
    chatOpen = c.id;
    await save();
    await syncOnce();
    await chatSend("Sollten wir eine Aufgabe anlegen: Fotos vom Treffen sortieren?", "text", c.id);
    await syncOnce();
    return c.id;
  });
  await syncNow(b);
  // iPad: Vorschlag ausführen, neue Frage; Maßnahmen-Vorschlag (ab 2.16) muss die Übertragung überstehen
  await b.evaluate(async (id) => {
    chatOpen = id;
    const m = S.chatMsgs.find((x) => x.chat === id && (x.actions || []).length);
    const x = m.actions[0];
    x.status = "laeuft";
    const r = await runAction(x, "gruender");
    x.status = r.ok ? "erledigt" : "fehler";
    touch(m);
    const c = chatById(id);
    addMsg(c, { role: "assistant", text: "Testantwort mit Maßnahme", engine: "ki", actions: [{ id: uid(), type: "measure.add", args: { title: "Story am Vortag", metric: "noshow", checkAt: "2026-04-01" }, title: "Als Maßnahme verfolgen: „Story am Vortag“", lvl: 1, status: "vorschlag", note: "" }] });
    await save();
    return syncOnce();
  }, cid);
  await syncNow(a);
  // iPhone: Maßnahmen-Vorschlag verwerfen, weiterschreiben
  await a.evaluate(async (id) => {
    const m = S.chatMsgs.find((x) => x.chat === id && (x.actions || []).some((y) => y.type === "measure.add"));
    m.actions[0].status = "verworfen";
    touch(m);
    await chatSend("Danke, und was noch?", "text", id);
    return syncOnce();
  }, cid);
  await syncNow(b);
  await syncNow(a);
  expect(await open(a)).toEqual([]);
  expect(await open(b)).toEqual([]);
  const sa = await acts(a),
    sb = await acts(b);
  expect(sa).toEqual(sb); // beide Geräte gleich
  expect(Object.values(sa)).toContain("erledigt+key"); // Schutz gegen doppelte Ausführung bleibt erhalten
  expect(sa["Als Maßnahme verfolgen: „Story am Vortag“"]).toBe("verworfen"); // nicht „fehler“, nicht verloren
  expect(Object.values(sa).some((v) => v.startsWith("fehler"))).toBe(false);
  // Chat-Titel aus der ersten Nachricht ohne Konflikt übernommen
  expect(await b.evaluate((id) => chatById(id).title, cid)).toContain("Sollten wir eine Aufgabe anlegen");
  // weitere Durchgänge ändern nichts mehr (kein Hin und Her)
  const v1 = await a.evaluate(() => S.chatMsgs.map((m) => m.updatedAt).join(","));
  for (const p of [a, b, a, b]) await syncNow(p);
  expect(await a.evaluate(() => S.chatMsgs.map((m) => m.updatedAt).join(","))).toBe(v1);
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test("Gleichzeitige Änderungen an derselben Nachricht (offline auf beiden Geräten): verlustfrei zusammengeführt, keine Entscheidung nötig", async ({ browser }) => {
  const { a, b } = await twoDevices(browser);
  const ids = await a.evaluate(async () => {
    const c = newChat("Planung");
    const m = addMsg(c, { role: "assistant", text: "Zwei Vorschläge", engine: "ki", actions: [
      { id: "x1", type: "task.add", args: { title: "Flyer drucken" }, title: "Aufgabe anlegen: „Flyer drucken“", lvl: 1, status: "vorschlag" },
      { id: "x2", type: "task.add", args: { title: "Raum anfragen" }, title: "Aufgabe anlegen: „Raum anfragen“", lvl: 1, status: "vorschlag" },
    ] });
    await save();
    await syncOnce();
    return { c: c.id, m: m.id };
  });
  await syncNow(b);
  // offline: iPhone verwirft x1, iPad führt x2 aus; beide ändern denselben Chat-Titel nicht
  await a.evaluate(async (id) => {
    const m = S.chatMsgs.find((x) => x.id === id);
    m.actions.find((x) => x.id === "x1").status = "verworfen";
    touch(m);
    await save();
  }, ids.m);
  await b.evaluate(async (id) => {
    const m = S.chatMsgs.find((x) => x.id === id);
    m.actions.find((x) => x.id === "x2").status = "erledigt";
    touch(m);
    await save();
  }, ids.m);
  await syncNow(a);
  await syncNow(b);
  await syncNow(a);
  for (const p of [a, b]) {
    expect(await open(p)).toEqual([]);
    expect(await p.evaluate((id) => S.chatMsgs.find((x) => x.id === id).actions.map((x) => x.status), ids.m)).toEqual(["verworfen", "erledigt"]);
  }
});

test("Echter Widerspruch: Chat auf beiden Geräten unterschiedlich umbenannt → verständliche Anzeige mit beiden Namen, Zeitpunkt und Unterschied; Übernahme wirkt", async ({ browser }) => {
  const { a, b } = await twoDevices(browser);
  const cid = await a.evaluate(async () => {
    const c = newChat("Meetup-Planung");
    addMsg(c, { role: "user", text: "Erste Nachricht" });
    await save();
    await syncOnce();
    return c.id;
  });
  await syncNow(b);
  for (const [p, t] of [[a, "Planung Frühling"], [b, "Planung Sommer"]])
    await p.evaluate(
      async ([id, t]) => {
        const c = chatById(id);
        c.title = t;
        c.auto = false;
        touch(c);
        await save();
      },
      [cid, t],
    );
  await syncNow(a);
  await syncNow(b);
  const st = await state(b);
  const c = st.conflicts.find((x) => !x.resolved && x.coll === "chats");
  expect(c).toBeTruthy();
  await nav(b, "more");
  const card = b.locator(`[data-conflict="${c.id}"]`);
  await expect(card).toContainText("KI-Chat: unterschiedlich geändert");
  await expect(card).toContainText("Planung Sommer");
  await expect(card).toContainText("Planung Frühling");
  await expect(card).toContainText("Name von dir");
  await expect(card).toContainText("1 Nachricht(en)");
  await expect(card).toContainText("geändert");
  await expect(card.locator(".cf-diff")).toContainText("Titel:");
  // andere Version übernehmen: wirkt tatsächlich (bis 2.17 blieb der Chat unverändert)
  const before = await b.evaluate((id) => chatById(id).title, cid);
  await card.locator('button[data-v="other"]').click();
  const after = await b.evaluate((id) => chatById(id).title, cid);
  expect(after).not.toBe(before);
  expect(["Planung Frühling", "Planung Sommer"]).toContain(after);
});

test("Chat auf einem Gerät gelöscht, auf dem anderen weitergeführt: Chat und neue Nachrichten bleiben erhalten; sonst wird die Löschung übernommen", async ({ browser }) => {
  const { a, b } = await twoDevices(browser);
  const [c1, c2] = await a.evaluate(async () => {
    const x = newChat("Wird weitergeführt");
    addMsg(x, { role: "user", text: "Alt 1" });
    const y = newChat("Wird gelöscht");
    addMsg(y, { role: "user", text: "Alt 2" });
    await save();
    await syncOnce();
    return [x.id, y.id];
  });
  await syncNow(b);
  // iPhone löscht beide Chats; iPad schreibt danach noch in den ersten
  await a.evaluate(async (ids) => {
    for (const id of ids) {
      const c = chatById(id);
      c.deleted = true;
      c.deletedAt = Date.now();
      touch(c);
      S.chatMsgs = S.chatMsgs.filter((m) => m.chat !== id);
    }
    await save();
  }, [c1, c2]);
  await b.evaluate(async (id) => {
    await new Promise((r) => setTimeout(r, 20));
    addMsg(chatById(id), { role: "user", text: "Neu auf dem iPad geschrieben" });
    await save();
  }, c1);
  await syncNow(a);
  await syncNow(b);
  await syncNow(a);
  for (const p of [a, b]) {
    const r = await p.evaluate(([x, y]) => ({ kept: !S.chats.find((c) => c.id === x).deleted, msgs: chatMsgs(x).map((m) => m.text), gone: !!S.chats.find((c) => c.id === y).deleted }), [c1, c2]);
    expect(r.kept).toBe(true);
    expect(r.msgs).toContain("Neu auf dem iPad geschrieben");
    expect(r.gone).toBe(true);
  }
});

test("Bestehende Konflikte aus früheren Versionen (Scheinkonflikte, verfälschte Zustände): beim Start automatisch verlustfrei aufgelöst; echte bleiben sichtbar", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const r = await page.evaluate(async () => {
    const c = { id: "c-alt", title: "Wochenplanung", auto: true, createdAt: 1, updatedAt: 1000, revs: [] };
    const base = { id: "m-alt", chat: "c-alt", role: "assistant", text: "Antwort", at: 900, via: "text", engine: "ki" };
    const act = (s, key) => ({ id: "a1", type: "task.add", args: { title: "Fotos" }, title: "Aufgabe anlegen: „Fotos“", lvl: 1, status: s, note: "", ...(key ? { key } : {}) });
    // aktueller Stand: durch die alte Übertragung verfälscht (Vorschlag → Fehler, Schutzschlüssel fehlt)
    const cur = { ...base, actions: [act("fehler")], updatedAt: 2000, revs: [] };
    const other = { ...base, actions: [act("vorschlag", "m-alt:fotos")], updatedAt: 2000, revs: [] };
    S.chats.push(c);
    S.chatMsgs.push(cur);
    S.conflicts.push(
      { id: "k1", key: "chatMsgs:m-alt:2000", kind: "record", coll: "chatMsgs", ref: "m-alt", kept: clone(cur), other: clone(other), at: 1, resolved: false },
      { id: "k2", key: "chats:c-alt:900", kind: "record", coll: "chats", ref: "c-alt", kept: clone(c), other: { ...clone(c), title: "Neuer Chat", updatedAt: 900 }, at: 1, resolved: false },
      { id: "k3", key: "chats:c-alt:950", kind: "record", coll: "chats", ref: "c-alt", kept: clone(c), other: { ...clone(c), title: "Ganz anderer Name", auto: false, updatedAt: 950 }, at: 1, resolved: false },
    );
    await save();
    return true;
  });
  expect(r).toBe(true);
  await page.reload();
  await ready(page);
  const s = await state(page);
  const k = Object.fromEntries(s.conflicts.map((c) => [c.id, c.resolved ? c.auto : "offen"]));
  expect(k.k1).toBe("automatisch verlustfrei zusammengeführt");
  expect(k.k2).toBe("automatisch verlustfrei zusammengeführt");
  // eigener Name schlägt automatischen: auch eindeutig → aufgelöst, Name übernommen
  expect(k.k3).toBe("automatisch verlustfrei zusammengeführt");
  expect(s.chats.find((c) => c.id === "c-alt")).toMatchObject({ title: "Ganz anderer Name", auto: false });
  const m = s.chatMsgs.find((x) => x.id === "m-alt");
  expect(m.actions[0]).toMatchObject({ status: "vorschlag", key: "m-alt:fotos" }); // verfälschter Zustand repariert
  expect(m.updatedAt).toBeGreaterThan(2000); // wird an das andere Gerät weitergegeben
  // Startseite meldet keinen Datenkonflikt mehr
  await nav(page, "home");
  await expect(page.locator(".card.rec", { hasText: "Datenkonflikt" })).toHaveCount(0);
});

test("Eingangsprüfung: Chat-Nachrichten mit allen Auftragsarten und -zuständen bleiben bei der Übertragung unverändert", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const r = await page.evaluate(() => {
    const out = [];
    for (const type of ["task.add", "task.done", "drafts", "repair", "memory.add", "task.delete", "measure.add"])
      for (const status of ["offen", "vorschlag", "laeuft", "erledigt", "abgelehnt", "verworfen", "doppelt", "fehler", "rueckgaengig"]) {
        const m = { id: "m" + out.length, chat: "c1", role: "assistant", text: "x", at: 1, via: "text", updatedAt: 5, revs: [], actions: [{ id: "a" + out.length, type, title: "T", lvl: 1, status, key: "k", args: { title: "T" } }] };
        const c = cleanChatMsg(m);
        out.push(c.actions.length === 1 && c.actions[0].status === status && c.actions[0].key === "k" && same(m, c) && same(cleanChatMsg(c), c));
      }
    return out.every(Boolean) && out.length;
  });
  expect(r).toBe(63);
});
