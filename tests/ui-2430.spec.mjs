// Version 2.43.0: Herkunft statt Wortlaut (Claude-Ergebnis ist nie „Rechnung/Beleg“), Entscheidungsvorlagen mit
// annehmen/ablehnen/zurückstellen, gemeinsames Wissen statt Kopierauftrag, Chat-Absicht (Fragen ändern nichts),
// aufklappbare Einzelheiten, zusammengeführte Wochenvorschläge, Meetup-Datumskonflikt ohne Überschreiben,
// Quoten ohne Datenbasis = unbekannt, „erfolgreich“ aufgeteilt. Nur künstliche Daten (Musterstadt, example.invalid).
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const WISSEN = (at) => ({
  wissen: [{ art: "meetup_ort", region: "Musterstadt", at, auftrag: "abcd1234ef", zusammenfassung: "Recherche (künstlich): zwei öffentliche Räume mit Tischen in Musterstadt; Bedingungen unbekannt.", befunde: ["Bürgerhaus Musterstadt vermietet Räume"], vorschlaege: [{ titel: "Bürgerhaus anfragen", begruendung: "zentral" }], quellen: ["https://example.invalid/buergerhaus"] }],
  offen: [],
});

function agentStatus(now) {
  return {
    einstellungen: { notaus: false, levels: { management: 2 } },
    bereiche: { management: { name: "Management", max: 4 } },
    stufen: ["Aus", "Beobachten", "Vorbereiten", "Ausführen nach Freigabe", "Selbstständig"],
    stufenGrenze: 3,
    letzterLauf: now - 5 * 6e4,
    gesundheit: { ok: true, checks: [] },
    kontingent: { req: 40, writes: 12, runs: 30, exec: 1, grenzen: { anfragen: 2000, schreiben: 500, kostenlos: 100000 } },
    aktionen: {},
  };
}

test("Claude-Ergebnis über ein Meetup ist „Recherche-Ergebnis“, nie „Rechnung/Beleg“; Entscheidung mit annehmen/ablehnen/zurückstellen", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const k = await page.evaluate((st) => {
    const now = Date.now();
    window.VL_AGENT_URL = "http://127.0.0.1:9/agent"; // nie aufgerufen
    AGENT.status = st;
    AGENT.items = [
      { id: "c1", idem: "auftrag:c:zf:meetup", quelle: "claude", extern: true, status: "offen", sev: 1, area: "management", created: now, titel: "Recherche: Meetup-Ort Musterstadt", detail: "Ergebnis von Claude. Rechnung und Zahlung erfolgen vor Ort beim Verzehr; Beleg auf Wunsch." },
      { id: "e1", idem: "auftrag:e:zf:meetup", quelle: "auftrag", status: "offen", sev: 2, area: "management", created: now, titel: "Entscheidung: Meetup ohne Ort", detail: "Ausgangslage: Meetup in 4 Tagen ohne Ort.\nOptionen:\nA) Ort anfragen\nEmpfehlung: C) Termin verschieben." },
      { id: "m1", idem: "email:1", quelle: "email", extern: true, status: "offen", sev: 1, area: "management", created: now, titel: "Ihre Rechnung Nr. 12", detail: "E-Mail von buchhaltung (example.invalid): Rechnung im Anhang" },
    ];
    AGENT.recent = [];
    AGENT.at = now;
    agentPaint("", false);
    return AGENT.items.map((i) => agKat(i)[1]);
  }, agentStatus(Date.now()));
  expect(k).toEqual(["Recherche-Ergebnis", "Entscheidung", "Rechnung/Beleg"]);
  await expect(page.locator('[data-ag="c1"] .agk')).toHaveText("Recherche-Ergebnis");
  await expect(page.locator('[data-ag="c1"] button[data-v="freigeben"]')).toHaveText("Zur Kenntnis genommen");
  const e = page.locator('[data-ag="e1"]');
  await expect(e.locator('button[data-v="freigeben"]')).toHaveText("Empfehlung annehmen");
  await expect(e.locator('button[data-v="ablehnen"]')).toHaveText("Ablehnen");
  await expect(e.locator('button[data-v="spaeter"]')).toHaveText("Zurückstellen");
  await expect(e).toContainText("Empfehlung: C) Termin verschieben"); // Vorlage vollständig sichtbar, nicht versteckt
  expect(g.errors).toEqual([]);
});

test("Gemeinsames Wissen: der Chat nutzt die vorhandene Claude-Recherche statt eines Kopierauftrags; laufender Auftrag wird genannt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate((W) => {
    const now = Date.now();
    AUF_WISSEN = null;
    const ohne = rechercheOderWissen("ort", S, now);
    wissenAktualisieren({ ...W, wissen: W.wissen.map((w) => ({ ...w, at: now - 3 * 864e5 })) });
    const mit = rechercheOderWissen("ort", S, now);
    wissenAktualisieren({ wissen: [], offen: [{ id: "f00dcafe11", ausfuehrer: "claude", claude: { art: "meetup_ort" }, statusName: "An Claude übermittelt", created: now }] });
    const laeuft = rechercheOderWissen("ort", S, now);
    return { ohne: ohne.map((b) => b.k), mit: mit.map((b) => b.t).join(" | "), mitK: mit.map((b) => b.k), laeuft: laeuft.map((b) => b.t).join(" | "), laeuftK: laeuft.map((b) => b.k) };
  }, WISSEN(0));
  expect(r.ohne).toContain("vorlage"); // nur ohne Ergebnis und ohne laufenden Auftrag
  expect(r.mitK).not.toContain("vorlage");
  expect(r.mitK).not.toContain("fakt"); // externe Recherche ist nie ein bestätigter Fakt
  expect(r.mit).toMatch(/Recherche von Claude: Meetup-Ort \(Musterstadt\)/);
  expect(r.mit).toMatch(/externe Recherche, ungeprüft/);
  expect(r.mit).toMatch(/example\.invalid\/buergerhaus/);
  expect(r.laeuftK).not.toContain("vorlage");
  expect(r.laeuft).toMatch(/Claude recherchiert bereits .*f00dcafe.*ein neuer Auftrag ist nicht nötig/);
  expect(g.errors).toEqual([]);
});

test("Chat-Absicht: Informations- und Analysefragen ändern nichts; Arbeitsaufträge werden als solche erkannt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() =>
    [
      "Wie viele Aufgaben sind überfällig?",
      "Was sind die 5 wichtigsten Maßnahmen?",
      "Welche Aufgaben kannst du selbst erledigen?",
      "Recherchiere einen Ort für das Meetup",
      "Soll ich das Meetup verschieben?",
      "Erledige alles, was du selbst erledigen darfst",
      "Löse das Problem mit dem Meetup-Ort",
    ].map((t) => chatAbsicht(t)),
  );
  expect(r).toEqual(["info", "analyse", "faehigkeit", "recherche", "entscheidung", "arbeit", "problem"]);
  // Eine Analysefrage verändert keine Daten
  const vorher = await page.evaluate(() => JSON.stringify([S.tasks.length, S.memory.length, (S.studio && S.studio.posts.length) || 0]));
  await page.evaluate(() => chatAbsicht("Analysiere die Lage und nenne Prioritäten"));
  expect(await page.evaluate(() => JSON.stringify([S.tasks.length, S.memory.length, (S.studio && S.studio.posts.length) || 0]))).toBe(vorher);
  expect(g.errors).toEqual([]);
});

test("Lange Chat-Berichte: wichtige Ergebnisse oben, Einzelheiten aufklappbar (mindestens 44 px Tippfläche)", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  await page.evaluate(() => {
    const B = [
      { k: "h", t: "Ergebnis" },
      { k: "fakt", t: "Zwei Dubletten zusammengeführt." },
      { k: "h", t: "Nicht erlaubt bzw. nur durch dich", d: 1 },
      { k: "hinweis", t: "E-Mail-Versand nur durch dich.", d: 1 },
      { k: "hinweis", t: "Zahlungen nur durch dich.", d: 1 },
    ];
    sheet(`<h1>Bericht</h1><div id="tb">${chatBloeckeHtml(B)}</div><button data-a="close">Schließen</button>`);
  });
  const det = page.locator("#tb details.cb-det");
  await expect(det).toHaveCount(1);
  await expect(det.locator("summary")).toContainText("Nicht erlaubt bzw. nur durch dich · 2 Punkte");
  await expect(page.locator("#tb")).toContainText("Zwei Dubletten zusammengeführt."); // Wichtiges sichtbar
  await expect(det.locator(".cb").first()).toBeHidden(); // Einzelheiten eingeklappt
  const h = await det.locator("summary").evaluate((s) => s.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(44);
  await det.locator("summary").click();
  await expect(det.locator(".cb").first()).toBeVisible();
  expect(g.errors).toEqual([]);
});

test("Meetup-Datum aus mehreren Quellen widersprüchlich: Hinweis mit allen Angaben, nichts überschrieben, kein Termin an den Agenten", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(
    ([d1, d2]) => {
      const now = Date.now();
      S.meetup = { ...(S.meetup || {}), date: d2, place: "", updatedAt: now };
      const [y, m, d] = d1.split("-");
      S.memory.push({ id: "mm1", title: "Nächstes Meetup", text: "Das Meetup findet am " + d + "." + m + "." + y + " statt.", cat: "Meetups", status: "confirmed", active: true, date: d1, createdAt: now - 5 * 864e5, updatedAt: now - 5 * 864e5 });
      const vorher = JSON.stringify([S.meetup.date, S.memory.find((x) => x.id === "mm1").text]);
      FIND_MEMO = null;
      const f = findings().find((x) => x.id === "mt-konflikt");
      const z = zfBauen(S, now, 0);
      return { f: f && { title: f.title, action: f.action }, nachher: JSON.stringify([S.meetup.date, S.memory.find((x) => x.id === "mm1").text]), vorher, zMeetup: z.meetup || null };
    },
    [day(5), day(9)],
  );
  expect(r.f).toBeTruthy();
  expect(r.f.title).toMatch(/Meetup-Datum widersprüchlich/);
  expect(r.f.action).toMatch(/Zuletzt geändert: Meetup-Karte/);
  expect(r.f.action).toMatch(/nicht automatisch übernommen/);
  expect(r.f.action).toMatch(/Gedächtnis „Nächstes Meetup“/);
  expect(r.nachher).toBe(r.vorher); // nichts überschrieben
  expect(r.zMeetup).toBeNull(); // unklarer Termin geht nicht als feststehend an den Agenten
  // gleiche Angaben → kein Hinweis
  const ok = await page.evaluate((d2) => {
    const m = S.memory.find((x) => x.id === "mm1");
    const [y, mo, d] = d2.split("-");
    m.text = "Das Meetup findet am " + d + "." + mo + "." + y + " statt.";
    FIND_MEMO = null;
    return findings().some((x) => x.id === "mt-konflikt");
  }, day(9));
  expect(ok).toBe(false);
  expect(g.errors).toEqual([]);
});

test("Quote ohne Datenbasis: 0 % Annahme bei 0 Einladungen ist „unbekannt“, kein Befund; mit Einladungen wird bewertet", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate((t) => {
    const mk = (key, name, value) => ({ id: "m-" + key, key, name, unit: key === "invite_rate" ? "%" : "", goal: "", entries: [{ id: "e-" + key, date: t, value, status: "confirmed", source: "manual" }] });
    S.metrics = S.metrics.filter((m) => !["invite_rate", "invites"].includes(m.key));
    S.metrics.push(mk("invite_rate", "Annahmequote Einladungen", 0), mk("invites", "Versendete Einladungen", 0));
    FIND_MEMO = null;
    const ohne = { befund: findings().some((f) => f.id === "q-invite"), basis: quoteHatBasis("invite_rate"), karte: mCardHtml(S.metrics.find((m) => m.key === "invite_rate")) };
    S.metrics.find((m) => m.key === "invites").entries[0].value = 25;
    FIND_MEMO = null;
    const mit = { befund: findings().some((f) => f.id === "q-invite"), basis: quoteHatBasis("invite_rate") };
    // Grundgröße unbekannt: 0 % ist kein Befund, 12 % belegt Einladungen und wird bewertet
    S.metrics = S.metrics.filter((m) => m.key !== "invites");
    FIND_MEMO = null;
    const nullUnbekannt = findings().some((f) => f.id === "q-invite");
    S.metrics.find((m) => m.key === "invite_rate").entries[0].value = 12;
    FIND_MEMO = null;
    const zwoelf = findings().some((f) => f.id === "q-invite");
    return { ohne, mit, nullUnbekannt, zwoelf };
  }, day(0));
  expect(r.ohne.basis).toBe(false);
  expect(r.ohne.befund).toBe(false);
  expect(r.ohne.karte).toMatch(/unbekannt/);
  expect(r.ohne.karte).toMatch(/keine schlechte Quote/);
  expect(r.mit.basis).toBe(true);
  expect(r.mit.befund).toBe(true);
  expect(r.nullUnbekannt).toBe(false);
  expect(r.zwoelf).toBe(true);
  expect(g.errors).toEqual([]);
});

test("Aufträge-Übersicht: „erfolgreich“ nach Routine, eigener Arbeit, Claude und App aufgeteilt; Übersprungenes kein Erfolg; Wissen sichtbar", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const html = await page.evaluate((W) => {
    const t = aufErfolgAufteilung({ erfolgreich: 16, routineErledigt: 14, claudeErfolgreich: 2, uebersprungen: 3, test_erfolgreich: 1 });
    wissenAktualisieren({ ...W, wissen: W.wissen.map((w) => ({ ...w, at: Date.now() })) });
    sheet(`<h1>Agent</h1>${t}${wissenHtml(wissenFuer("ort").ergebnisse)}<button data-a="close">Schließen</button>`);
    return t;
  }, WISSEN(0));
  expect(html).toMatch(/Routine 14 · Claude 2/);
  expect(html).toMatch(/Testaufträge getrennt: 1/);
  expect(html).toMatch(/übersprungen \(kein Erfolg\): 3/);
  expect(html).toMatch(/belegte Geschäftswirkung: 0/);
  await expect(page.locator("#agWissen details")).toHaveCount(1);
  await expect(page.locator("#agWissen summary")).toContainText("Meetup-Ort · Musterstadt");
  expect(g.errors).toEqual([]);
});

test("Oberer Rand: deckender Randstreifen gegen die Randunschärfe von iOS – ab 2.45 echtes Element mit Mindesthöhe auch ohne oberen Sicherheitsbereich; Layout unverändert", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const css = [...document.styleSheets].flatMap((s) => [...s.cssRules].map((x) => x.cssText)).join("\n");
    const k = document.getElementById("kopfrand");
    const c = k && getComputedStyle(k);
    const t = document.querySelector("#app .hdr h1").getBoundingClientRect();
    // oben am Rand liegt das deckende Element (für WebKit als fester Kopfbereich erkennbar), nicht der Inhalt
    const oben = document.elementFromPoint(innerWidth / 2, 2);
    return {
      rand: /--rand:\s*min\(16px,\s*env\(safe-area-inset-top/.test(css),
      vorher: /body::before\s*\{[^}]*position:\s*fixed/.test(css),
      pos: c && c.position,
      hoehe: k && k.getBoundingClientRect().height,
      bg: c && c.backgroundColor,
      padding: getComputedStyle(document.documentElement).paddingTop,
      titel: t.top,
      oben: oben && oben.id,
    };
  });
  expect(r.rand).toBe(true);
  expect(r.vorher).toBe(false);
  expect(r.pos).toBe("fixed");
  expect(r.hoehe).toBe(12); // ohne Sicherheitsbereich mindestens 12 Punkte (bis 2.44: 0 – auf dem iPhone daher wirkungslos)
  expect(r.bg).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  expect(r.oben).toBe("kopfrand");
  // kompaktes Layout bleibt: kein zusätzlicher Abstand, Titel weiter oben (nicht 48 Punkte tiefer) und nicht verdeckt
  expect(r.padding).toBe("0px");
  expect(r.titel).toBeLessThan(40);
  expect(r.titel).toBeGreaterThanOrEqual(r.hoehe);
  expect(g.errors).toEqual([]);
});
