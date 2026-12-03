// 2.22.0 – Gedächtnis speichert den vollständigen Inhalt (Fehler aus dem Gerätetest 2.20.0: Eintrag „Aktuelles operatives
// Unternehmensziel“ ohne Inhalt, Art und Kategorie „Entscheidung“, im neuen Chat nicht abrufbar).
// Gesamter Ablauf: Chat-Nachricht → Vorschlag (Titel, Art, Kategorie, Inhalt sichtbar) → Bestätigung → Speicherung →
// Abruf in einem neuen Chat. Leerer Inhalt wird nie als gespeichert gemeldet; vorhandene fehlerhafte Einträge werden
// erkannt, aber nie automatisch ergänzt. Nur künstliche Daten; KI-Gegenstelle mit Attrappe.
import { test, expect } from "@playwright/test";
import { state } from "./helpers.mjs";
import { setupVoice, msgCount } from "./voice-fakes.mjs";

const ZIEL = "Bis Ende März 40 zahlende Teilnehmer pro Meetup in Berlin gewinnen";
const FRAGE_MERKEN = "Merke dir unser aktuelles Unternehmensziel: " + ZIEL + ".";
const live = (s) => s.memory.filter((m) => m.active !== false && !m.deleted && !m.kind);
const send = async (page, q) => {
  const n = await msgCount(page);
  await page.fill("#chatIn", q);
  await page.click('button[data-a="chatSend"]');
  await expect.poll(() => msgCount(page)).toBe(n + 2);
  return page.locator(".msg.ai .bub").last();
};
// Modell-Attrappe: schlägt beim Merken-Auftrag den Eintrag vor (Werkzeug merken_vorschlagen), sonst kurze Antwort
const modell = (args) => () => (input) => {
  const last = String(input.messages.at(-1).content || "");
  if (/merke dir/i.test(last) && input.tools) return { response: "Soll ich das so festhalten?", tool_calls: [{ name: "merken_vorschlagen", arguments: args }] };
  return { response: "[Fakt] Laut Datenlage ist das aktuelle Ziel festgehalten." };
};
const kiAn = { aufgaben: true, kennzahlen: true, gedaechtnis: true };

test("Ziel aus dem Chat: Vorschlag zeigt Titel, Art, Kategorie und vollständigen Inhalt; nach Bestätigung gespeichert; im neuen Chat abrufbar", async ({ page }) => {
  const { calls, errors } = await setupVoice(page, { freigaben: kiAn, chat: modell({ titel: "Aktuelles operatives Unternehmensziel", inhalt: ZIEL, art: "ziel" }) });
  await page.click('button[data-a="chatNew"]');
  const n0 = live(await state(page)).length;
  const bub = await send(page, FRAGE_MERKEN);
  const prev = bub.locator(".memprev");
  await expect(prev).toContainText("Aktuelles operatives Unternehmensziel");
  await expect(prev).toContainText("Ziel · Ziele");
  await expect(prev).toContainText(ZIEL);
  expect(live(await state(page)).length).toBe(n0); // erst nach Tippen gespeichert
  await bub.locator('button[data-a="chatAct"]').click();
  await expect(bub.locator(".ca")).toContainText("erledigt");
  await expect(bub.locator(".ca")).toContainText("Ziel · Ziele");
  const s = await state(page);
  const m = live(s).find((x) => x.title === "Aktuelles operatives Unternehmensziel");
  expect(m).toBeTruthy();
  expect(m.text).toBe(ZIEL);
  expect(m.art).toBe("ziel");
  expect(m.cat).toBe("Ziele");
  expect(m.status).toBe("confirmed");
  // neuer Chat: Ziel steht in der Datenlage für die KI (vollständig) und im Werkzeug „ziele“
  await page.click('button[data-a="chatBack"]');
  await page.click('button[data-a="chatNew"]');
  const vorher = calls.inputs.length;
  await send(page, "Was ist unser aktuelles Unternehmensziel?");
  const eingabe = JSON.stringify(calls.inputs.slice(vorher));
  expect(eingabe).toContain("WICHTIGSTES AKTUELLES (OPERATIVES) ZIEL: Aktuelles operatives Unternehmensziel – " + ZIEL);
  const ziele = await page.evaluate(() => kiZiele().map((b) => b.t).join("\n"));
  expect(ziele).toContain(ZIEL);
  // auch nach Neuladen (gespeichert, nicht nur im Arbeitsspeicher)
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof S !== "undefined" && S && S.memory ? (S.memory.find((x) => x.title === "Aktuelles operatives Unternehmensziel" && !x.deleted) || {}).text : null)).toBe(ZIEL);
  expect(errors).toEqual([]);
});

test("Alter Werkzeugaufruf ohne Inhalt (Fehlerfall 2.20.0): Inhalt aus den eigenen Worten des Gründers, Art/Kategorie erkannt – nie leer gespeichert", async ({ page }) => {
  await setupVoice(page, { freigaben: kiAn, chat: modell({ titel: "Aktuelles operatives Unternehmensziel", art: "" }) });
  await page.click('button[data-a="chatNew"]');
  const bub = await send(page, FRAGE_MERKEN);
  const prev = bub.locator(".memprev");
  await expect(prev).toContainText("Ziel · Ziele");
  await expect(prev).toContainText("40 zahlende Teilnehmer");
  await expect(prev).toContainText("aus deiner Nachricht übernommen");
  await bub.locator('button[data-a="chatAct"]').click();
  await expect(bub.locator(".ca")).toContainText("erledigt");
  const m = live(await state(page)).find((x) => x.title === "Aktuelles operatives Unternehmensziel");
  expect(m.text).toContain(ZIEL);
  expect([m.art, m.cat]).toEqual(["ziel", "Ziele"]);
});

test("Ohne Inhalt keine Bestätigung: kein Bestätigen-Knopf, Ausführen per Code wird abgelehnt; Inhalt ergänzen → gespeichert", async ({ page }) => {
  // Modell liefert nur einen Titel; die Nachricht des Gründers enthält keinen Inhalt (nur der Auftrag)
  await setupVoice(page, { freigaben: kiAn, chat: modell({ titel: "Aktuelles operatives Unternehmensziel", inhalt: "", art: "entscheidung" }) });
  await page.click('button[data-a="chatNew"]');
  const n0 = live(await state(page)).length;
  const bub = await send(page, "Merke dir das bitte.");
  await expect(bub.locator(".memprev")).toContainText("fehlt – bitte ergänzen");
  await expect(bub.locator('button[data-a="chatAct"]')).toHaveCount(0);
  // Bestätigung auf anderem Weg (z. B. Sprache/alter Knopf) → nichts gespeichert, kein „erledigt“
  const r = await page.evaluate(() => {
    const m = S.chatMsgs.at(-1);
    const x = m.actions.find((a) => a.type === "memory.add");
    return runAction(x, "gruender");
  }).catch((e) => ({ fehler: e.message }));
  expect(JSON.stringify(r)).toMatch(/fehlt – nichts gespeichert/);
  expect(live(await state(page)).length).toBe(n0);
  await expect(bub.locator(".ca")).not.toContainText("erledigt");
  // Inhalt ergänzen (Bearbeiten-Fenster)
  await bub.locator('button[data-a="chatActEdit"]').click();
  await expect(page.locator("#ce-x")).toBeVisible();
  await page.click('button[data-a="chatActEditSave"]');
  await expect(page.locator("#toast")).toContainText(/Inhalt/);
  await page.fill("#ce-x", ZIEL);
  await page.selectOption("#ce-a", "ziel");
  await page.click('button[data-a="chatActEditSave"]');
  const bub2 = page.locator(".msg.ai .bub").last();
  await expect(bub2.locator(".memprev")).toContainText(ZIEL);
  await bub2.locator('button[data-a="chatAct"]').click();
  await expect(bub2.locator(".ca")).toContainText("erledigt");
  const m = live(await state(page)).find((x) => x.title === "Aktuelles operatives Unternehmensziel");
  expect([m.text, m.art, m.cat]).toEqual([ZIEL, "ziel", "Ziele"]);
});

test("Speicherschicht und andere Arten: memCreate lehnt leeren Inhalt ab; Art/Kategorie je Art automatisch; leere Aufgabe abgelehnt", async ({ page }) => {
  await setupVoice(page, { ki: false });
  const r = await page.evaluate(() => {
    const out = {};
    try {
      memCreate({ title: "Aktuelles operatives Unternehmensziel", text: "" });
      out.leer = "gespeichert";
    } catch (e) {
      out.leer = e.message;
    }
    const det = (t) => {
      const p = memProposal({ title: memTitleOf(t), text: t });
      return p.art + "/" + p.cat;
    };
    out.arten = {
      ziel: det("Unser Ziel ist, bis Juni 30 Teilnehmer je Meetup zu haben."),
      entscheidung: det("Wir haben entschieden, die Meetups nur noch samstags zu machen."),
      praeferenz: det("Ich bevorzuge kurze Antworten ohne Fachbegriffe."),
      erfahrung: det("Instagram-Reels haben bei uns mehr Anmeldungen gebracht als Plakate."),
      kein_zielgruppe: det("Die Zielgruppe sind Berufstätige zwischen 25 und 40."),
    };
    out.legacy = memProposal({ title: "Aktuelles operatives Unternehmensziel", cat: "Entscheidung" });
    // Antwort von Claude/ChatGPT einlesen: auch Ein-Satz-Aussagen behalten ihren Inhalt
    out.extern = externalSuggestions("[Empfehlung] Kooperation mit dem Sportverein im Viertel testen.", "Claude").map((c) => c.text);
    return out;
  });
  expect(r.leer).toMatch(/Inhalt fehlt/);
  expect(r.arten.ziel).toBe("ziel/Ziele");
  expect(r.arten.entscheidung.startsWith("entscheidung/")).toBe(true);
  expect(r.arten.praeferenz.startsWith("praeferenz/")).toBe(true);
  expect(r.arten.erfahrung.startsWith("erfahrung/")).toBe(true);
  expect(r.arten.kein_zielgruppe.startsWith("ziel/")).toBe(false);
  expect(r.legacy.fehlt).toBe("Inhalt"); // Titel allein ist kein Inhalt – nichts erfinden
  expect(r.extern).toEqual(["Kooperation mit dem Sportverein im Viertel testen."]);
  // Aufgaben: leerer/zu kurzer Titel wird nicht als erledigt gemeldet
  const t0 = (await state(page)).tasks.filter((t) => !t.deleted).length;
  const a = await page.evaluate(() => runAction({ id: "x1", type: "task.add", args: { title: " " } }, "gruender").catch((e) => ({ fehler: e.message })));
  expect(JSON.stringify(a)).toMatch(/Titel fehlt/);
  expect((await state(page)).tasks.filter((t) => !t.deleted).length).toBe(t0);
});

test("Vorhandene fehlerhafte Einträge: erkannt (Befund, Hinweis in der Ansicht, KI fragt nach) – nie automatisch ergänzt", async ({ page }) => {
  const { calls } = await setupVoice(page, { freigaben: kiAn, chat: modell({}) });
  // Altbestand wie auf dem Gerät des Gründers (vor 2.22.0 gespeichert)
  await page.evaluate(async () => {
    S.memory.push({ id: "alt-leer", cat: "Entscheidung", art: "entscheidung", title: "Aktuelles operatives Unternehmensziel", text: "", status: "confirmed", date: today(), reason: "", result: "", private: false, active: true, createdAt: Date.now() });
    await save();
  });
  const f = await page.evaluate(() => {
    const L = [];
    memFindings((...a) => L.push(a));
    return L.find((a) => a[0] === "g-leer");
  });
  expect(f).toBeTruthy();
  expect(JSON.stringify(f)).toContain("Aktuelles operatives Unternehmensziel");
  // Ansicht Gedächtnis: Hinweis „Inhalt fehlt“
  await page.click('nav button[data-id="memory"]').catch(() => page.evaluate(() => go("memory")));
  await expect(page.locator(".mem-leer").first()).toContainText("Inhalt fehlt");
  // KI-Kontext: Kennzeichnung statt erfundenem Inhalt
  await page.click('nav button[data-id="ai"]');
  await page.click('button[data-a="chatNew"]');
  const vorher = calls.inputs.length;
  await send(page, "Was ist unser aktuelles Unternehmensziel?");
  expect(JSON.stringify(calls.inputs.slice(vorher))).toContain("INHALT FEHLT");
  // ab 2.22.1: auch die Zielübersicht nennt den falsch eingeordneten leeren Ziel-Eintrag (ohne Inhalt zu erfinden)
  const ziele = await page.evaluate(() => kiZiele().map((b) => b.t).join("\n"));
  expect(ziele).toContain("„Aktuelles operatives Unternehmensziel“ benennt ein Ziel, aber der INHALT FEHLT");
  // Eintrag unverändert (nichts ergänzt)
  const alt = (await state(page)).memory.find((x) => x.id === "alt-leer");
  expect(alt.text).toBe("");
  // Gründer bestätigt das Ziel neu (ohne Zahlen): keine „Dublette“ des leeren Eintrags, sondern Ersatz; Rückgängig stellt ihn wieder her
  const r = await page.evaluate(async () => {
    const x = { id: "neu1", type: "memory.add", args: { title: "Aktuelles operatives Unternehmensziel", text: "Mehr Stammkunden für die Meetups gewinnen", art: "ziel" } };
    const dup = existingDup(x);
    const res = await runAction(x, "gruender");
    const L = S.memory.filter((m) => m.active !== false && !m.deleted && m.title === "Aktuelles operatives Unternehmensziel");
    const nachher = L.map((m) => [m.id === "alt-leer", m.text]);
    undoAction(x);
    const alt = S.memory.find((m) => m.id === "alt-leer");
    return { dup: !!dup, ok: res.ok, detail: res.detail, nachher, altWieder: alt.active !== false };
  });
  expect(r.dup).toBe(false);
  expect(r.ok).toBe(true);
  expect(r.detail).toContain("ersetzt");
  expect(r.nachher).toEqual([[false, "Mehr Stammkunden für die Meetups gewinnen"]]);
  expect(r.altWieder).toBe(true);
  // lokaler Vorschlag aus eigenen Worten gilt ebenfalls nicht als Dublette, sondern als Aktualisierung
  const m = await page.evaluate(() => {
    const r = memMatch({ title: "Aktuelles operatives Unternehmensziel", text: "Mehr Stammkunden gewinnen", art: "ziel", cat: "Ziele" });
    return { dup: !!r.dup, conflict: r.conflict && r.conflict.id };
  });
  expect(m).toEqual({ dup: false, conflict: "alt-leer" });
});

test("Lokaler Weg ohne KI: „Merke dir …“ speichert den vollständigen Satz mit erkannter Art", async ({ page }) => {
  await setupVoice(page, { ki: false });
  await page.click('button[data-a="chatNew"]');
  const bub = await send(page, FRAGE_MERKEN);
  await expect(bub.locator(".memprev")).toContainText("40 zahlende Teilnehmer");
  const knopf = bub.locator('button[data-a="chatAct"]');
  if (await knopf.count()) await knopf.click();
  await expect.poll(async () => live(await state(page)).filter((m) => (m.text || "").includes("40 zahlende Teilnehmer")).length).toBe(1);
  const m = live(await state(page)).find((m) => (m.text || "").includes("40 zahlende Teilnehmer"));
  expect(m.title.length).toBeGreaterThan(3);
  expect([m.art, m.cat]).toEqual(["ziel", "Ziele"]);
});

test("Übernahme mehrerer Vorschläge: ein Eintrag ohne Inhalt blockiert die übrigen nicht und wird nicht als übernommen gemeldet", async ({ page }) => {
  await setupVoice(page, { ki: false });
  const n0 = live(await state(page)).length;
  await page.evaluate(() =>
    memExtractSheet(
      [
        { title: "Feste Patenschaften für Neue einführen", text: "Feste Patenschaften für Neue einführen, damit der Erstbesuch leichter fällt.", art: "empfehlung", cat: "Meetup", status: "estimate" },
        { title: "Aktuelles operatives Unternehmensziel", text: "", art: "ziel", cat: "Ziele" },
      ],
      "Test",
      "Test"
    )
  );
  await page.click('#sheet button[data-a="chatMemXSave"]');
  await expect(page.locator("#toast")).toContainText("1 ins Gedächtnis übernommen");
  await expect(page.locator("#toast")).toContainText("1 ohne Inhalt nicht gespeichert");
  const L = live(await state(page));
  expect(L.length).toBe(n0 + 1);
  expect(L.some((m) => m.title === "Aktuelles operatives Unternehmensziel")).toBe(false);
});
