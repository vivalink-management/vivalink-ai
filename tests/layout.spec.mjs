// Automatische Sichtprüfung der Oberfläche (ersetzt die manuelle Durchsicht auf iPhone und iPad weitgehend):
// jede Ansicht und jedes Fenster mit realistischen künstlichen Daten auf
// - waagerechtes Überlaufen der Seite,
// - Elemente, die rechts/links aus dem Bildschirm ragen,
// - abgeschnittene Texte (ohne bewusste Auslassungspunkte) und Knopftexte, die nicht passen,
// - zu kleine Tippflächen,
// - feste Aktionsleiste außerhalb des Bildschirms und Inhalte, die unter der Navigationsleiste verschwinden.
// Läuft in allen Projekten (Desktop, iPhone, iPad; in GitHub Actions zusätzlich WebKit) und zusätzlich auf einem kleinen iPhone (375 px).
// Grenze: Echte Geräte (Schriftgrößen-Einstellung, Safari-Leisten, Tastatur) können abweichen.
import { test, expect } from "@playwright/test";
import { seed, nav, guard, openAuftraege, mehrGruppe, agentAktuell } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";
import { setupVoice, msgCount } from "./voice-fakes.mjs";

const NOW = new Date("2026-03-02T09:00:00");
function rich() {
  const s = v2State();
  s.studio = { brand: { region: "Testregion mit einem recht langen Namen", signup: "Registrierung über vivalink.me", colorsConfirmed: true, website: "vivalink.me" }, settings: {}, posts: [], learned: {} };
  s.meetup = { date: "2026-03-10", place: "Ein Ort mit ziemlich langem Namen am Marktplatz", goal: "20", note: "", updatedAt: 1 };
  s.tasks.push({ id: "t-long", title: "Eine sehr lange Aufgabenbeschreibung, die auf dem iPhone sicher umbrechen muss, ohne abgeschnitten zu werden", prio: "hoch", area: "Marketing", due: "2026-02-20", done: false, updatedAt: 1 });
  s.tasks.push({ id: "t-dep", title: "Abhängige Aufgabe", prio: "mittel", area: "App", due: "", after: "t-long", done: false, updatedAt: 1 });
  return s;
}
async function fill(page) {
  await page.evaluate(async () => {
    const slots = planSlots(sm()).slice(0, 8);
    importPlan(
      JSON.stringify({
        posts: slots.map((s, i) => ({
          ...s,
          title: "Beitrag mit einem langen internen Titel Nummer " + i,
          hook: "Einstieg " + "abcdefgh"[i],
          slides: s.type === "karussell" ? [{ template: "cover", title: "Titel" }, { template: "info", title: "Info", text: "Eins\nZwei" }, { template: "abschluss", title: "Ende" }] : [{ template: "frage", title: "Frage?" }],
          caption: i === 2 ? "Nur 9 € – vivalink.me" : "Text mit Handlungsaufforderung auf vivalink.me",
          hashtags: ["#Vivalink"],
        })),
      }),
    );
    for (const m of S.metrics.slice(0, 3)) {
      addVal(m.id, { date: addDays(today(), -8), value: 10, status: "confirmed" });
      addVal(m.id, { date: today(), value: 14, status: "confirmed" });
    }
    await save();
  });
}
/* Prüft das sichtbare Layout und liefert eine Liste von Problemen */
async function issues(page, scope) {
  return page.evaluate((scope) => {
    const out = [];
    const W = document.documentElement.clientWidth;
    const d = (el) => (el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.dataset.a ? `[${el.dataset.a}]` : "") + " „" + (el.innerText || el.value || "").trim().slice(0, 30) + "“").replace(/\s+/g, " ");
    if (document.documentElement.scrollWidth > W + 1) out.push("Seite breiter als der Bildschirm (" + document.documentElement.scrollWidth + " > " + W + ")");
    const root = document.querySelector(scope);
    if (!root) return ["Bereich fehlt: " + scope];
    const scrollX = ".prev, .chips, .edtabs";
    for (const el of root.querySelectorAll("*")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || el.closest("[hidden]")) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (el.closest(scrollX) && !el.matches(scrollX)) continue; // waagerecht scrollbare Leisten (gewollt)
      if (r.right > W + 1 || r.left < -1) out.push("ragt aus dem Bildschirm: " + d(el));
      const clips = ["hidden", "clip"].includes(cs.overflowX);
      if (clips && el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== "ellipsis" && !el.matches("canvas, .thumb, .bar, textarea, input")) out.push("Inhalt abgeschnitten: " + d(el));
      if (el.matches("button, select, input:not([type=checkbox]):not([type=hidden]):not([type=file])")) {
        if (el.matches("button") && el.scrollWidth > el.clientWidth + 2) out.push("Knopftext passt nicht: " + d(el));
        if (r.height < 30) out.push("Tippfläche zu klein (" + Math.round(r.height) + " px): " + d(el));
      }
    }
    // feste Aktionsleiste im Bildschirm
    const bar = root.querySelector(".abar");
    if (bar) {
      const br = bar.getBoundingClientRect();
      if (br.bottom > innerHeight + 1 || br.top < 0) out.push("Aktionsleiste nicht vollständig sichtbar");
    }
    return [...new Set(out)];
  }, scope);
}
/* ab 2.46: Zahlen in Kennzahlzeilen stehen in einer Zeile; Eingabefelder überlappen sich nicht */
async function zahlenUndFelder(page, scope) {
  return page.evaluate((scope) => {
    const out = [];
    const root = document.querySelector(scope);
    if (!root) return ["Bereich fehlt: " + scope];
    for (const b of root.querySelectorAll(".kv > b")) {
      const r = b.getBoundingClientRect();
      // nur Zahlen (z. B. „250“, „1 / 2“, „12 %“, „~2,8 Std.“); längere Texte dürfen umbrechen
      if (!r.height || !(b.classList.contains("zahl") || /^[~≈]?\s?[\d.,\s/%+–-]+(\s?(Std\.|Min\.|%|×|€))?$/.test(b.innerText.trim()))) continue;
      const lh = parseFloat(getComputedStyle(b).lineHeight) || parseFloat(getComputedStyle(b).fontSize) * 1.3;
      if (b.getClientRects().length > 1 || r.height > lh * 1.6) out.push("Zahl umgebrochen: „" + b.innerText.trim().slice(0, 20) + "“");
    }
    const F = [...root.querySelectorAll("input:not([type=checkbox]):not([type=hidden]):not([type=file]), select, textarea")].filter((e) => e.getBoundingClientRect().height);
    for (let i = 0; i < F.length; i++)
      for (let j = i + 1; j < F.length; j++) {
        const a = F[i].getBoundingClientRect(),
          c = F[j].getBoundingClientRect();
        if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push("Felder überlappen: " + (F[i].id || F[i].tagName) + " / " + (F[j].id || F[j].tagName));
      }
    return out;
  }, scope);
}
/* Letztes Element der Seite darf nicht unter der Navigationsleiste verschwinden */
async function bottomClear(page) {
  return page.evaluate(async () => {
    scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((r) => setTimeout(r, 50));
    const last = [...document.querySelectorAll("#app > *")].filter((e) => e.getBoundingClientRect().height).pop();
    const navTop = document.querySelector("nav").getBoundingClientRect().top;
    return !last || last.getBoundingClientRect().bottom <= navTop + 1;
  });
}

for (const small of [false, 375, 320]) {
  test.describe(small ? `Kleines iPhone (${small} px, auch „vergrößerte Anzeige“)` : "Gerätegröße des Projekts", () => {
    test.beforeEach(async ({ page }, info) => {
      test.skip(small && !info.project.name.includes("iphone"), "kleines iPhone nur im iPhone-Projekt");
      if (small) await page.setViewportSize({ width: small, height: small === 320 ? 568 : 667 });
      await page.clock.setFixedTime(NOW);
    });

    test("Hauptansichten: nichts läuft über, nichts ist abgeschnitten oder verdeckt", async ({ page }) => {
      const g = await guard(page);
      await seed(page, { state: rich() });
      await fill(page);
      const found = {};
      for (const tab of ["home", "tasks", "memory", "studio", "ai", "more"]) {
        await nav(page, tab);
        await page.waitForTimeout(150);
        const i = [...(await issues(page, "#app")), ...(await issues(page, "nav"))];
        if (i.length) found[tab] = i;
        if (!(await bottomClear(page))) (found[tab] = found[tab] || []).push("letzter Inhalt unter der Navigationsleiste");
      }
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
    });

    test("Ab 2.37.0: Hinweis mit vorbereiteter Lösung und Lösungsweg, Agent-Vorgänge mit sechs Fragen und Belegen, Lernstand", async ({ page }) => {
      const g = await guard(page);
      await seed(page, { state: rich() });
      await fill(page);
      const found = {};
      const chk = async (name, sel) => {
        await page.waitForTimeout(150);
        const i = await issues(page, sel);
        if (i.length) found[name] = i;
      };
      await page.evaluate(() => {
        const d = (n) => addDays(today(), n);
        S.tasks.push(
          { id: "lo1", title: "Überfällige Aufgabe mit einem langen Titel zur Prüfung der Darstellung", prio: "hoch", area: "Meetup", due: d(-4), done: false, updatedAt: Date.now() },
          { id: "lo2", title: "Zweite überfällige Aufgabe", prio: "mittel", area: "Marketing", due: d(-2), done: false, updatedAt: Date.now() },
        );
        S.memory.push(
          { id: "lw1", cat: "Meetup", title: "Teilnahmebeitrag", text: "10 Euro pro Person", status: "confirmed", date: d(-30), active: true, createdAt: 1, updatedAt: 1 },
          { id: "lw2", cat: "Meetup", title: "Teilnahmebeitrag", text: "15 Euro pro Person", status: "confirmed", date: d(-1), active: true, createdAt: 2, updatedAt: 2 },
        );
        return save().then(() => render());
      });
      await page.click('button[data-a="all"]').catch(() => {});
      await page.evaluate(() => document.querySelectorAll("#app .card.rec details").forEach((x) => (x.open = true)));
      await expect(page.locator("#app .lsg").first()).toBeVisible();
      await chk("Startseite/Lösungsweg", "#app");
      // ab 2.53: Wochen-Vorbericht des Agenten (Karte auf der Startseite → Fenster; danach im Paket-Fenster)
      await page.evaluate(() => {
        const d = (n) => addDays(today(), n);
        VB = { at: Date.now(), v: { v: 1, woche: "2026-W51", tag: today(), erstellt: Date.now() - 3600e3, zustand: "2026-W51:layout", tempo: { faellig7: 4, offen: 9, ueberfaellig: 2, einschaetzung: "angespannt" }, fristen: { hoch7: 2, geballt: true, ballung: [{ datum: d(3), n: 3, hoch: 1, kategorien: ["marketing", "meetup"] }] }, trend: { richtung: "fallend", stand: d(0), werte: {}, warnungen: [{ kennzahl: "registrierungenEcht", wert: 7 }] }, massnahmen: { wirksam: 0, unwirksam: 1, offen: 1, ohneBewertung: 0, ueberpruefen: true }, marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 0, veroeffentlicht30: 2, luecke: true }, meetup: { datum: d(6), tage: 6, ortBekannt: false, ohneOrt: true }, aktualitaet: { kennzahlen: d(0), kennzahlenTage: 0, veraltet: [] }, aussagen: [{ art: "fakt", thema: "tempo", t: "4 Frist(en) in den nächsten 7 Tagen, 9 offene und 2 überfällige Aufgabe(n)." }, { art: "prognose", thema: "trend", t: "Bei gleichem Verlauf sinkt die Zahl der Registrierungen weiter (unsichere Fortschreibung)." }], vorwocheGleich: true, technik: { messungTag: 5, verbesserungen: [{ id: "claude_quellen_noetig", t: "Fehlende eigene Fähigkeit: wiederholt an Claude übergeben (quellen noetig)", beleg: "3× im Messzeitraum", nutzen: 4, aufwand: 3 }], stand: { claude_quellen_noetig: { stufe: "weiterhin", seit: "2026-W49", wochen: 3, woche: "2026-W51", wieder: true } } }, gerueste: { tag: d(0), meetupVorlauf: { datum: d(6), tage: 6, schritte: [{ k: "ort", t: "Ort festlegen", am: d(-8), status: "ueberfaellig" }] }, marketingRaster: { ziel: "anmeldungen", jeWoche: 3, termine: [{ datum: d(2), thema: "meetup_ankuendigung" }], regel: "x" }, pruefTermine: [{ am: d(4), was: "Vorabprüfung Meetup am " + d(6) + ": Anmeldungen und Ort (sehr langer Prüftext zur Darstellung auf schmalen Bildschirmen)", art: "vorab" }, { am: d(7), was: "Wirkungsprüfung Meetup am " + d(6) + ": Teilnahme gegenüber Anmeldungen", art: "wirkung" }], hinweis: "x" }, grenzen: ["Keine Titel, Texte oder Beträge: Aufgaben, Gedächtnis, Entwürfe und Finanzen sind verschlüsselt – der Agent sieht nur Kategorien, Zahlen und Daten der freigegebenen Zusammenfassung."] } };
        // ab 2.54: Verbesserungspotenziale (erfolglose Reparaturen, wiederholte Fehlschläge) im Paket-Fenster
        INC = { sent: [], items: { "err:render.liste": { key: "err:render.liste", title: "Fehler „render.liste“ beim Aufbau sehr langer Aufgabenlisten mit vielen Untereinträgen", reparaturen: [{ at: Date.now() - 7200e3, ok: false, wie: "erneut zeichnen" }, { at: Date.now() - 3600e3, ok: false, wie: "erneut zeichnen" }], versuche: [] }, "err:sync.merge": { key: "err:sync.merge", title: "Fehler „sync.merge“ bei der Zusammenführung sehr langer Datenstände auf mehreren Geräten", reparaturen: [{ at: Date.now() - 7200e3, ok: false, wie: "erneut versuchen" }, { at: Date.now() - 3600e3, ok: false, wie: "erneut speichern" }], versuche: [], wiederkehrend: 1 } } };
        for (let i = 0; i < 3; i++) ACTIONS.push({ at: Date.now() - i * 60e3, name: "plan.apply", lvl: 2, by: "auto", ok: false, detail: "Zeitüberschreitung beim Speichern einer sehr langen vorbereiteten Lösung" });
        render();
      });
      await expect(page.locator("#vorbericht")).toBeVisible();
      await chk("Startseite/Vorbericht", "#app");
      await page.click('#vorbericht [data-a="vorbericht"]');
      await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((x) => (x.open = true)));
      await expect(page.locator("#sheet #vbInhalt")).toBeVisible();
      await chk("Vorbericht", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      // ab 2.50: Arbeitspakete (Karte auf der Startseite → Fenster, alle Pakete aufgeklappt)
      await expect(page.locator("#pakete")).toBeVisible();
      await page.click('#pakete [data-a="pakete"]');
      await page.evaluate(() => document.querySelectorAll("#sheet details.ap").forEach((x) => (x.open = true)));
      await expect(page.locator("#sheet .ap").first()).toBeVisible();
      await chk("Arbeitspakete", "#sheet");
      // ab 2.52: fertiges Arbeitsergebnis (Textfeld + Kopieren) und Entlastungskarte (7 Tage)
      await expect(page.locator("#sheet .ap-ergebnis").first()).toBeAttached();
      await page.locator("#sheet .ap-ergebnis").first().scrollIntoViewIfNeeded();
      await chk("Arbeitspakete/Ergebnis", "#sheet");
      await expect(page.locator("#apEntlastung")).toBeAttached();
      await page.locator("#apEntlastung").scrollIntoViewIfNeeded();
      await chk("Arbeitspakete/Entlastung", "#sheet");
      await page.locator("#apVorbericht").scrollIntoViewIfNeeded();
      await chk("Arbeitspakete/Vorbericht", "#sheet");
      // ab 2.54: Verbesserungspotenziale (bestehendes Paket-Fenster, kein neuer Menüpunkt)
      await expect(page.locator("#apVerbesserung li").first()).toBeVisible();
      await page.locator("#apVerbesserung").scrollIntoViewIfNeeded();
      await chk("Arbeitspakete/Verbesserungspotenziale", "#sheet");
      // ab 2.55: Stufe je Potenzial und vorbereiteter Entwicklungsauftrag (Textfeld + Kopieren)
      await expect(page.locator("#apVerbesserung .vp-stufe").first()).toBeVisible();
      await page.locator("#apVerbesserung textarea.vp-auftrag").first().scrollIntoViewIfNeeded();
      await chk("Arbeitspakete/Entwicklungsauftrag", "#sheet");
      // ab 2.56: Auftrag für den geschützten Korrekturablauf (aufgeklappt, Kopierknopf)
      await page.evaluate(() => document.querySelectorAll("#apVerbesserung details.vp-ablauf").forEach((x) => (x.open = true)));
      await expect(page.locator('#apVerbesserung [data-a="vpKopie"]').first()).toBeVisible();
      await page.locator('#apVerbesserung [data-a="vpKopie"]').first().scrollIntoViewIfNeeded();
      await chk("Arbeitspakete/Auftrag Ablauf", "#sheet");
      // ab 2.55: fertige Ergebnisse, gebündelte Rückfragen, verbleibende Schritte
      for (const id of ["#apSchritte", "#apErgebnisse", "#apRueckfragen"]) {
        await expect(page.locator(id)).toBeAttached();
        await page.locator(id).scrollIntoViewIfNeeded();
        await chk("Arbeitspakete/" + id.slice(3), "#sheet");
      }
      await expect(page.locator('#sheet [data-ap="mensch"]').first()).toBeAttached();
      await page.locator('#sheet [data-ap="mensch"]').first().scrollIntoViewIfNeeded();
      await chk("Arbeitspakete/Verbleibende Schritte", "#sheet");
      // ab 2.56: Gruppe je Schritt (Chip), Zahl je Gruppe und Übernahme der Agent-Ergebnisse (bestehendes Fenster)
      await expect(page.locator('#sheet [data-ap="mensch"] .er-gruppe').first()).toBeAttached();
      await expect(page.locator("#sheet #apSchritte [data-er-gruppe]")).toHaveCount(6);
      await page.locator("#sheet #apSchritte").scrollIntoViewIfNeeded();
      await chk("Arbeitspakete/Schritt-Gruppen", "#sheet");
      await page.evaluate(() => document.querySelectorAll("#sheet #agUebernahme").forEach((x) => (x.open = true)));
      await expect(page.locator("#sheet #agUebernahme li")).toHaveCount(10);
      await page.locator("#sheet #agUebernahme").scrollIntoViewIfNeeded();
      await chk("Arbeitspakete/Agent-Übernahme", "#sheet");
      await page.locator("#sheet > div").evaluate((d) => (d.scrollTop = d.scrollHeight));
      await chk("Arbeitspakete unten", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      await nav(page, "memory");
      await chk("Gedächtnis/Widerspruch", "#app");
      await nav(page, "more");
      await page.click('button[data-a="lern"]');
      await chk("Lernstand", "#sheet");
      await page.evaluate(() => {
        close();
        window.VL_AGENT_URL = "http://127.0.0.1:9/agent";
        const now = Date.now();
        AGENT.status = { einstellungen: { notaus: false, levels: { technik: 2 } }, bereiche: { technik: { name: "Technik", max: 4 }, email: { name: "E-Mail", max: 2 } }, stufen: ["Aus", "Beobachten", "Vorbereiten", "Ausführen nach Freigabe", "Selbstständig"], stufenGrenze: 3, letzterLauf: now - 6e4, gesundheit: { ok: true, checks: [] }, kontingent: { req: 1, writes: 1, runs: 1, exec: 0, grenzen: { anfragen: 2000, schreiben: 500, kostenlos: 100000 } }, aktionen: { hinweis: { area: null, klasse: "vorbereiten", titel: "Hinweis" } }, ueberwachung: { ziele: [{ key: "w", name: "Webseite", ok: true, anbieter: "Squarespace" }] } };
        AGENT.items = [
          { id: "s1", status: "offen", sev: 1, titel: "Sicherheit der Webseite verbessern: Webseite (4)", detail: "Kein Rahmenschutz\nVorbereitete Lösung (Cloudflare, statische Webseite): Datei „_headers“", created: now, area: "technik", action: { type: "hinweis" } },
          { id: "r1", status: "offen", sev: 1, titel: "Rechnung: „Rechnung mit einem sehr langen Betreff zur Prüfung 2026-12“", detail: "E-Mail von beispiel-anbieter.invalid. Inhalt nur in Gmail.", created: now, area: "email", extern: true, quelle: "email" },
          { id: "r2", status: "offen", sev: 2, titel: "Mahnung: „Zahlungserinnerung Rechnung 2026-12“", detail: "E-Mail von beispiel-anbieter.invalid. Inhalt nur in Gmail.", created: now, area: "email", extern: true, quelle: "email" },
          { id: "k1", status: "offen", sev: 3, titel: "Datenbank nicht erreichbar", detail: "Fehler 503 seit 10 Minuten. Der Agent wiederholt mit Wartezeit.", created: now, area: "technik" },
        ];
        AGENT.recent = [];
        AGENT.at = now;
        agentPaint("", false);
        document.querySelectorAll("#sheet details").forEach((x) => (x.open = true));
      });
      await expect(page.locator('#sheet [data-ag="s1"] .agw')).toBeVisible();
      await chk("Agent/Erklärungen", "#sheet");
      await page.locator("#sheet > div").evaluate((d) => (d.scrollTop = d.scrollHeight));
      await chk("Agent/Erklärungen unten", "#sheet");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
    });

    test("Ab 2.36.1: Kennzahlen-Raster und „Alle Kennzahlen“, lange Aufgabenliste, Agent-Fenster mit mitlaufender Schließen-Leiste", async ({ page }) => {
      const g = await guard(page);
      await seed(page, { state: rich() });
      await fill(page);
      const found = {};
      const chk = async (name, sel) => {
        await page.waitForTimeout(150);
        const i = await issues(page, sel);
        if (i.length) found[name] = i;
      };
      await expect(page.locator("#kpis .kpi")).toHaveCount(4);
      await chk("Startseite/Raster", "#app");
      await page.click('button[data-a="allMet"]');
      await chk("Startseite/Alle Kennzahlen", "#app");
      if (!(await bottomClear(page))) found.alle = ["letzter Inhalt unter der Navigationsleiste"];
      await page.evaluate(() => {
        for (let i = 0; i < 60; i++) S.tasks.push({ id: "lp" + i, title: "Lange Liste " + i + " mit einem etwas längeren Titel zur Prüfung", prio: ["hoch", "mittel", "niedrig"][i % 3], area: "App", due: "", done: false, createdAt: 1, updatedAt: 1 });
        return save();
      });
      await nav(page, "tasks");
      await expect(page.locator('button[data-a="taskMore"]')).toBeVisible();
      await chk("Aufgaben/seitenweise", "#app");
      if (!(await bottomClear(page))) found.aufgaben = ["letzter Inhalt unter der Navigationsleiste"];
      await page.evaluate(() => {
        window.VL_AGENT_URL = "http://127.0.0.1:9/agent";
        const now = Date.now();
        AGENT.status = { einstellungen: { notaus: false, levels: { technik: 2 } }, bereiche: { technik: { name: "Technik", max: 4 } }, stufen: ["Aus", "Beobachten", "Vorbereiten", "Ausführen nach Freigabe", "Selbstständig"], stufenGrenze: 3, letzterLauf: now - 6e4, gesundheit: { ok: true, checks: [] }, kontingent: { req: 1, writes: 1, runs: 1, exec: 0, grenzen: { anfragen: 2000, schreiben: 500, kostenlos: 100000 } }, aktionen: {} };
        AGENT.items = Array.from({ length: 8 }, (_, i) => ({ id: "x" + i, status: "offen", sev: (i % 3) + 1, titel: "Vorgang mit langem Titel zur Prüfung der Darstellung " + i, detail: "Beschreibung ".repeat(30), created: now - i, area: "technik" }));
        AGENT.recent = [];
        AGENT.at = now;
        agentPaint("", false);
      });
      await expect(page.locator("#sheet .shbar")).toHaveCount(1);
      await chk("Agent/oben", "#sheet");
      await page.locator("#sheet > div").evaluate((d) => (d.scrollTop = d.scrollHeight));
      await expect(page.locator("#sheet .shbar button")).toBeInViewport();
      await chk("Agent/unten", "#sheet");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
    });

    test("Fenster: Beitrag bearbeiten (alle Bereiche), Markenprofil, Aufgabe, Autonomie, Synchronisierung, Diagnose", async ({ page, context }) => {
      await context.addInitScript(() => (window.VL_SYNC_URL = "http://127.0.0.1:4173"));
      const g = await guard(page);
      await seed(page, { state: rich() });
      await fill(page);
      const found = {};
      const check = async (name) => {
        await page.waitForTimeout(200);
        const i = await issues(page, "#sheet");
        if (i.length) found[name] = i;
      };
      await nav(page, "studio");
      await page.locator('[data-a="stOpen"]').nth(2).click();
      for (const t of ["vorschau", "text", "gestaltung", "termin"]) {
        const tabBtn = page.locator(`#sheet [data-a="stTab"][data-id="${t}"]`);
        if (await tabBtn.isVisible()) await tabBtn.click();
        await check("Beitrag/" + t);
      }
      await page.click("#sheet .abar button[data-a='stClose']");
      await page.click('button[data-a="stBrand"]');
      await check("Markenprofil");
      await page.click('#sheet button[data-a="close"]');
      await page.click('button[data-a="stPrompt"]');
      await check("Monatsplan");
      await page.click('#sheet button[data-a="close"]');
      await nav(page, "tasks");
      await page.click('[data-a="editTask"][data-id="t-dep"]');
      await check("Aufgabe");
      await page.click('#sheet button[data-a="close"]');
      await nav(page, "more");
      await page.click('button[data-a="auto"]');
      await check("Autonomie");
      // ab 2.44: Kategorie-Freigaben aufgeklappt (Erklärungen, Dauer-Auswahl, Einschalten)
      for (const d of await page.locator("#auKat details.kat summary").all()) await d.click();
      await check("Autonomie/Kategorie-Freigaben");
      // ab 2.55: Unabhängigkeit von Claude (im bestehenden Bereich „Fähigkeiten“)
      await page.locator("#unabh summary").click();
      await page.locator("#unabh li").last().scrollIntoViewIfNeeded();
      await check("Autonomie/Unabhängigkeit");
      await page.click('#sheet button[data-a="close"]');
      await page.click('button[data-a="sync"]');
      await check("Synchronisierung");
      await page.click('#sheet button[data-a="close"]');
      // gekoppelt, aber nur dieses Gerät im Datenspeicher → Hinweis „Zusammenführen“
      await page.evaluate(() => kvPut("sync-config", { vid: "a".repeat(32), token: "b".repeat(64), mk: "c", kv: 1, version: 1, last: Date.now(), devices: {}, recoveryAt: Date.now() }));
      await page.click('button[data-a="sync"]');
      await expect(page.locator("#syMergeCard")).toBeVisible();
      await check("Synchronisierung/Zusammenführen");
      await page.click('#sheet button[data-a="close"]');
      await page.evaluate(() => kvPut("sync-config", null));
      await page.click('button[data-a="kpi"]');
      await check("Verwaltung");
      await page.click('#sheet button[data-a="close"]');
      // Verwaltung: Zustände „Problem beim Abruf“ und „Zugang widerrufen“
      for (const [name, cfg] of [
        ["Verwaltung/Fehler", { token: "ab".repeat(32), since: 1, last: Date.now() - 3600e3, fails: 2, lastError: { at: Date.now(), msg: "Verwaltung nicht erreichbar (503) – ein recht langer Fehlertext zum Umbrechen" } }],
        ["Verwaltung/widerrufen", { token: "ab".repeat(32), since: 1, last: 1, fails: 1, revoked: Date.now(), lastError: { at: Date.now(), msg: "Zugang widerrufen – bitte neu koppeln" } }],
        ["Verwaltung/Testkonten nicht gekennzeichnet", { token: "ab".repeat(32), since: 1, last: Date.now(), fails: 0, lastError: null, meta: { excludesTestAccounts: false, excludesDemoMeetups: true, testData: null } }],
        ["Verwaltung/Testdaten getrennt", { token: "ab".repeat(32), since: 1, last: Date.now(), fails: 0, lastError: null, meta: { excludesTestAccounts: true, excludesDemoMeetups: true, testData: { accounts: 1234, bookings: 56789, invitations: 4321, payments: 123456.78, refunds: 98765.43 } } }],
      ]) {
        await page.evaluate(async (c) => ((window.VL_KPI_URL = "http://127.0.0.1:4173/kpi/ok"), await kvPut("kpi-config", c)), cfg);
        await page.click('button[data-a="kpi"]');
        await check(name);
        await page.click('#sheet button[data-a="close"]');
      }
      // Verwaltung: geprüfte Geschäftskennzahlen (v2) mit allen Werten, Lücken, Prüffällen und Parallelbetrieb (14 Tage)
      await page.evaluate(async () => {
        window.VL_KPI_URL = "http://127.0.0.1:4173/kpi2/ok";
        const d = today();
        const current = Object.fromEntries(KPI_V2_KEYS.map((k, i) => [k, { value: i % 7 === 3 ? null : 123456.78 + i, status: i % 7 === 3 ? "nicht_verfuegbar" : "ok", date: d }]));
        await kvPut("kpi-config", { token: "ab".repeat(32), since: 1, last: Date.now(), fails: 0, lastError: null, format: 2, meta: { excludesTestAccounts: true, excludesDemoMeetups: true, testData: { accounts: 3, bookings: 2, invitations: 1, payments: 12.34, refunds: 5.67 } }, v2: { at: Date.now(), date: d, incomplete: true, missing: ["verlauf", "comparison"], current, quality: { konten_echt: 1, konten_pruefen: 3, konten_test: 5, zahlungen_ohne_modus: 0, einladungen_zusammengefuehrt: 2 }, realSince: "2026-11-30" } });
        const log = [];
        for (let i = 13; i >= 0; i--) if (i !== 9) log.push({ at: Date.now() - i * 864e5, ok: i !== 6, fehler: i === 6 ? ["klassen_summe_gleich_profile"] : [], unerklaert: [], incomplete: false, comparison: [] });
        await kvPut("kpi-parallel", log);
        await loadKpiState();
      });
      await page.click('button[data-a="kpi"]');
      await expect(page.locator("#kpPar")).toBeVisible();
      await check("Verwaltung/geprüfte Kennzahlen und Parallelbetrieb");
      await page.click('#sheet button[data-a="close"]');
      await page.evaluate(async () => ((window.VL_KPI_URL = ""), await kvPut("kpi-config", null), await kvPut("kpi-parallel", null), await loadKpiState()));
      // ab 2.59: Fehlerlage der Prüfläufe mit langen Meldungen und Fundstellen (künstlich)
      await page.evaluate(() => {
        const t = (h) => new Date(Date.now() - h * 3600e3).toISOString();
        const runs = [
          { id: 1, name: "Live-Prüfung Veröffentlichung", run_number: 1, status: "completed", conclusion: "failure", created_at: t(1), head_sha: "a" },
          { id: 2, name: "Tests", run_number: 2, status: "completed", conclusion: "failure", created_at: t(5), head_sha: "a" },
          { id: 3, name: "Tests", run_number: 3, status: "completed", conclusion: "success", created_at: t(4), head_sha: "a" },
        ];
        const details = { 1: { jobs: [{ id: 10, conclusion: "failure", steps: [{ name: "Veröffentlichte App mit allen Offline-Dateien vergleichen", conclusion: "failure" }] }], ann: [] }, 2: { jobs: [{ id: 20, conclusion: "failure", steps: [{ name: "Tests", conclusion: "failure" }] }], ann: [{ path: "tests/update-testdaten-mit-sehr-langem-dateinamen.spec.mjs", start_line: 69, annotation_level: "failure", title: "[webkit-iphone] › x", message: "Error: Service Worker nach 30 s nicht bereit – Version 2.9.0, Zustand installierend, Steuerung keine, Registrierungen 1" }] } };
        CI_LAGE = ciLage({ runs, details });
      });
      await page.click('button[data-a="diag"]');
      await page.waitForTimeout(400);
      await expect(page.locator("#sheet")).toContainText("Automatische Prüfläufe");
      await check("Diagnose");
      await page.click('#sheet button[data-a="close"]');
      await nav(page, "more");
      await page.click('button[data-a="mail"]');
      await check("E-Mail-Antwort (leer)");
      await page.fill("#mlText", "Hallo, ich möchte gern am nächsten Treffen teilnehmen und habe eine ziemlich lange Frage zum Ablauf, zum Treffpunkt und dazu, ob ich jemanden mitbringen darf.");
      await page.fill("#mlZiel", "Gern willkommen, Begleitung ist möglich");
      await page.click('#sheet button[data-a="mailGen"]');
      await expect(page.locator("#mlOut")).toBeVisible();
      await check("E-Mail-Antwort (Entwurf mit Hinweisen)");
      await page.click('#sheet button[data-a="mailClose"]');
      await nav(page, "more"); // ab 2.36: Werkzeuge nur unter „Mehr“
      await page.click('button[data-a="report"]');
      await check("Wochenbericht");
      await page.click('#sheet button[data-a="close"]');
      await openAuftraege(page);
      await page.click('[data-a="tpl"][data-id="week"]');
      await page.fill("#ans", '```json\n{"format":"vivalink-actions","version":1,"tasks":[{"title":"Eine ziemlich lange Aufgabe aus der Antwort der KI mit vielen Wörtern","prio":"hoch","area":"Meetup","dueDays":5,"why":"Begründung mit etwas mehr Text, damit umgebrochen werden muss"}]}\n```');
      await page.click('button[data-a="ansTasks"]');
      await check("Aufgaben übernehmen");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
    });

    test("KI-Chat und Sprachmodus: Chatliste, Unterhaltung mit Aufträgen, Menüs, KI-Einstellungen, Sprachanzeige", async ({ page }) => {
      const g = await guard(page);
      // Spracherkennung/-ausgabe als Attrappe (nur für die Anzeige)
      await page.addInitScript(() => {
        window.SpeechRecognition = window.webkitSpeechRecognition = class {
          start() {}
          abort() {}
        };
        Object.defineProperty(window, "speechSynthesis", { value: { getVoices: () => [{ name: "Anna (Erweitert)", lang: "de-DE" }], speak() {}, cancel() {} }, configurable: true });
        window.SpeechSynthesisUtterance = function (t) {
          this.text = t;
        };
      });
      await seed(page, { state: rich() });
      await page.evaluate(async () => {
        const c = newChat("Ein ziemlich langer Chattitel zur Wochenplanung mit vielen Wörtern und mehr");
        addMsg(c, { role: "user", text: "Bereite drei Instagram-Beiträge für nächste Woche vor und erkläre mir ausführlich, warum genau diese Themen sinnvoll sind." });
        addMsg(c, { role: "assistant", text: "x", engine: "lokal", blocks: [{ k: "h", t: "Kennzahlen" }, { k: "fakt", t: "Gesamtzahl der Registrierungen: 120 (Stand 9.3.2026, Verwaltung, ohne Testkonten) · 7 Tage: +2 (+29 %) · Ziel 150" }, { k: "test", t: "Getrennt, nicht in den Kennzahlen: 4 Testkonten, 3 Buchungen, 2 Einladungen, Zahlungen 27 €, Erstattungen 0 €." }, { k: "empfehlung", t: "Sehr lange Empfehlung ohne Leerzeichen: Einladungstextverbesserungsmaßnahmenvorschlagsliste" }], actions: [{ id: "a1", type: "memory.add", args: { title: "x" }, title: "Ins Gedächtnis übernehmen: „Eine lange Information, die wir bestätigen sollen“", lvl: 2, status: "offen", note: "Bitte auf dem Bildschirm bestätigen (nicht per Sprache)." }, { id: "a2", type: "task.add", args: {}, title: "Aufgabe anlegen: „Fotos sortieren“", lvl: 1, status: "erledigt", undo: { task: "zz" } }, { id: "a3", type: "task.add", args: { title: "Social-Media-Kampagne mit sehr langem Titel für die Prüfung" }, title: "Aufgabe anlegen: „Social-Media-Kampagne mit sehr langem Titel für die Prüfung“", lvl: 1, status: "vorschlag", note: "Nicht ausgeführt – das war eine Frage. Tippe auf „Ausführen“, wenn du das möchtest." }, { id: "a4", type: "task.add", args: {}, title: "Aufgabe anlegen: „Fotos“", lvl: 1, status: "doppelt", note: "Ähnlich schon vorhanden: „Fotos vom Meetup sortieren“ – nichts doppelt angelegt." }] });
        addMsg(c, { role: "user", text: "Kurz", via: "voice" });
        newChat("Zweiter Chat");
        await save();
      });
      const found = {};
      const check = async (name, scope = "#app") => {
        await page.waitForTimeout(150);
        const i = await issues(page, scope);
        if (i.length) found[name] = i;
      };
      await nav(page, "ai");
      await check("KI-Chat/Liste");
      if (!(await bottomClear(page))) found["KI-Chat/Liste"] = ["letzter Inhalt unter der Navigationsleiste"];
      await page.locator('[data-a="chatOpen"]', { hasText: "Ein ziemlich langer" }).click();
      await check("KI-Chat/Unterhaltung");
      // Eingabe und Senden bleiben über der Navigationsleiste sichtbar
      const clear = await page.evaluate(() => {
        const c = document.querySelector(".composer").getBoundingClientRect(),
          n = document.querySelector("nav").getBoundingClientRect();
        return c.bottom <= n.top + 1 && c.top >= 0;
      });
      if (!clear) (found["KI-Chat/Eingabe"] = found["KI-Chat/Eingabe"] || []).push("Eingabefeld verdeckt");
      for (const [btn, name] of [['button[data-a="chatMenu"]', "KI-Chat/Menü"], ['.msg.me button[data-a="chatMem"]', "KI-Chat/Gedächtnis"], [".ctitle", "KI-Chat/Umbenennen"]]) {
        await page.locator(btn).first().click();
        await check(name, "#sheet");
        await page.click('#sheet button[data-a="close"]');
      }
      await page.click('button[data-a="chatBack"]');
      await page.click('button[data-a="kiSettings"]');
      await check("KI-Einstellungen", "#sheet");
      // Unternehmensprofil und Playbook (ab 2.13): langer Entwurf, geöffneter Playbook-Text
      await page.click('#sheet button[data-a="kiProfil"]');
      await page.click('#sheet button[data-a="kiPfDraft"]');
      await page.fill("#pf-text", "Angebot und Besonderheit: " + "sehr langer Testtext ohne Leerzeichen Kleingruppentreffenvorbereitungsablaufbeschreibung ".repeat(12));
      await page.click("#pbText summary");
      await check("KI-Einstellungen/Profil und Playbook", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      await page.click('button[data-a="kiSettings"]');
      await page.evaluate(() => (VO_LOG = Array.from({ length: 30 }, (_, i) => ({ at: Date.now(), ev: "whisper", d: i + "00 ms, 42 Zeichen", st: "denkt", m: "server" }))));
      await page.click('#sheet button[data-a="close"]');
      await page.click('button[data-a="kiSettings"]');
      await page.click("#vo-log summary");
      await check("KI-Einstellungen/Sprachprotokoll", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      await page.locator('button[data-a="voiceStart"]').first().click();
      await expect(page.locator("#voicebar")).toBeVisible();
      await check("Sprachanzeige", "#voicebar");
      const vb = await page.evaluate(() => {
        const r = document.querySelector("#voicebar").getBoundingClientRect();
        return r.top >= 0 && r.right <= innerWidth + 1 && r.left >= -1;
      });
      if (!vb) found["Sprachanzeige"] = ["nicht vollständig sichtbar"];
      await check("KI-Chat/Sprachmodus aktiv");
      // mit langem Zwischenergebnis und „Fertig gesprochen“ sowie beim Vorlesen mit „Unterbrechen“ (ab 2.11.1)
      await page.evaluate(() => ((VO.interim = "Wie entwickelt sich Vivalink aktuell und welche Maßnahmen würdest du für die nächsten zwei Wochen ganz konkret empfehlen, damit wir mehr echte Nutzer gewinnen"), voiceBar()));
      await expect(page.locator('#voicebar button[data-a="voiceDone"]')).toBeVisible();
      await check("Sprachanzeige/Zwischenergebnis", "#voicebar");
      await page.evaluate(() => setState("spricht"));
      await expect(page.locator('#voicebar button[data-a="voiceInterrupt"]')).toBeVisible();
      await check("Sprachanzeige/Vorlesen", "#voicebar");
      // Hinweis und Vorwarnung mit „Weiter zuhören“ (ab 2.12)
      await page.evaluate(() => ((VO.hint = "Vorlesen reagiert gerade nicht – die Antwort steht im Chat (🔊 zum Vorlesen tippen)."), (VO.lastInput = vNow() - VO_T.idle + 5000), setState("hoert")));
      await expect(page.locator('#voicebar button[data-a="voiceKeep"]')).toBeVisible();
      await check("Sprachanzeige/Vorwarnung", "#voicebar");
      // Vorlesen nur per Tippen möglich (ab 2.12.1): großer Knopf „🔊 Antwort vorlesen“ zusätzlich zur Vorwarnung
      await page.evaluate(() => ((VO.tapText = "Antwort"), (VO.hint = "Vorlesen reagiert gerade nicht automatisch – tippe auf „🔊 Antwort vorlesen“."), voiceBar()));
      await expect(page.locator('#voicebar button[data-a="voiceSayTap"]')).toBeVisible();
      await check("Sprachanzeige/Antwort vorlesen", "#voicebar");
      await page.evaluate(() => ((VO.tapText = ""), voiceBar()));
      await page.click('#voicebar button[data-a="voiceStop"]');
      // dauerhafter Endhinweis (ab 2.12)
      await page.evaluate(() => ((VO.endInfo = { reason: "zu viele Geräusche ohne verständliche Sprache", detail: "Zur Sicherheit beendet (jede Aufnahme nutzt das kostenlose KI-Kontingent). Bitte in ruhigerer Umgebung neu starten.", at: Date.now() }), render()));
      await expect(page.locator("#voEnd")).toBeVisible();
      await check("KI-Chat/Endhinweis Sprachmodus");
      await page.click('#voEnd button[data-a="voiceEndOk"]');
      await openAuftraege(page);
      await check("KI-Chat/Aufträge");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
      expect(g.external).toEqual([]);
    });

    test("Gedächtnis (ab 2.14): Pflegekarte, Art und Prüfbedarf, Löschen, Formular mit Art, KI-Auswertung, Datenschutzhinweis", async ({ page }) => {
      const g = await guard(page);
      const st = rich();
      const L = "Eine sehr lange Entscheidung zur Meetup-Planung mit Begründung, die auf dem iPhone sicher umbrechen muss";
      st.memory.push(
        { id: "ml1", cat: "Entscheidung", art: "entscheidung", title: L, text: "Grund: künstlicher Testtext.", status: "confirmed", active: true, private: false, date: "2025-01-01", createdAt: 1, updatedAt: 1 },
        { id: "ml2", cat: "Marketing", art: "annahme", title: "Testannahme: Plakate in der Mensa bringen Anmeldungen", text: "", status: "estimate", active: true, private: false, date: "2026-02-20", createdAt: 1, updatedAt: 1 },
        { id: "ml3", cat: "Meetup", title: "Testort ist das Café am Markt", text: "", status: "confirmed", active: true, private: false, date: "2026-02-20", createdAt: 1, updatedAt: 1 },
        { id: "ml4", cat: "Meetup", title: "Testort ist das Café am Markt.", text: "", status: "confirmed", active: true, private: false, date: "2026-02-21", createdAt: 1, updatedAt: 1 },
      );
      await seed(page, { state: st });
      const found = {};
      const check = async (name, scope = "#app") => {
        await page.waitForTimeout(150);
        const i = await issues(page, scope);
        if (i.length) found[name] = i;
      };
      await nav(page, "memory");
      await expect(page.locator("#memCare")).toBeVisible();
      await check("Gedächtnis/Pflege");
      await page.click('#memCare button[data-a="memChk"]');
      await check("Gedächtnis/nur Prüfbedarf");
      if (!(await bottomClear(page))) found["Gedächtnis/nur Prüfbedarf"] = ["letzter Inhalt unter der Navigationsleiste"];
      await page.click('[data-mid="ml4"] button[data-a="memDel"]');
      await check("Gedächtnis/Löschen bestätigen");
      await page.click('#memCare button[data-a="memChk"]'); // wieder alle Einträge
      await page.locator('[data-a="editMem"][data-id="ml1"]').click();
      await expect(page.locator("#f-art")).toBeVisible();
      await check("Gedächtnis/Formular", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      await page.evaluate(() =>
        memExtractSheet([
          { title: "Meetups finden ab jetzt immer am ersten Donnerstag im Monat statt, weil der Ort dann frei ist", text: "Langer künstlicher Erläuterungstext ohne Leerzeichen Kleingruppentreffenvorbereitungsablauf", art: "entscheidung", cat: "Entscheidung", conflictTitle: "Meetups finden immer mittwochs statt" },
          { title: "Keine bezahlte Werbung im ersten Jahr", text: "", art: "praeferenz", cat: "Marketing" },
        ]),
      );
      await check("Gedächtnis/KI-Auswertung", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      await nav(page, "more");
      for (const grp of ["daten", "kopie", "schutz"]) await mehrGruppe(page, grp); // eingeklappte Gruppen geöffnet prüfen
      await page.locator("#privacy").scrollIntoViewIfNeeded();
      await check("Mehr/Datenschutz");
      // Startseite mit eingeschaltetem KI-Modell: Befunde mit „💬 Lösung mit KI“ (ab 2.15)
      await page.evaluate(() => ((KI_ON = true), render()));
      await nav(page, "home");
      await page.locator("#app details").first().evaluate((d) => (d.open = true)).catch(() => {});
      await check("Start/Befunde mit KI");
      // Phase 3 (ab 2.16): Monatsrückblick, Vorschläge aus einer Claude-Antwort, Störungsmeldungen in „Autonomie“
      await page.evaluate(async () => {
        const t = measureCreate({ title: "Eine Maßnahme mit einem recht langen Titel zur Erinnerung am Vortag als Instagram-Story", metric: "noshow", checkAt: today() });
        finishMeasure(t.id, "wirksam");
        await save();
        monthReviewSheet(today().slice(0, 7));
      });
      await check("Monatsrückblick", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      await page.evaluate(() => memExtractSheet(externalSuggestions("1. [Empfehlung] Feste Patenschaften für Neue einführen, damit der Erstbesuch deutlich leichter fällt und weniger absagen.\n[Annahme] Vermutlich sagen viele kurzfristig ab, weil sie vorher niemanden aus der Gruppe kennen.", "Claude"), "Vorschläge aus der Antwort", "Einschätzung"));
      await check("Vorschläge aus Claude-Antwort", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      await page.evaluate(async () => {
        await incState();
        INC.items["err:storage.save"] = { key: "err:storage.save", first: Date.now() - 4e6, last: Date.now(), seen: 3, sentAt: Date.now() - 3e6, ackAt: Date.now(), ack: { ok: true, text: "aabc: Ursache gefunden, Korrektur auf Zweig claude/stoerung-sehr-langer-zweigname-zum-test" }, id: "aabc", title: "Fehler „storage.save“", detail: "QuotaExceededError beim Speichern eines sehr langen Zustands (künstlich)" };
        INC.items.sync = { key: "sync", first: Date.now() - 9e6, last: Date.now(), seen: 4, sentAt: Date.now() - 1e6, ackAt: 0, ack: null, id: "async", title: "Synchronisierung funktioniert seit 3 Tagen nicht", detail: "Letzter Fehler: Server 503" };
        await incSave();
      });
      await nav(page, "more");
      await page.click('button[data-a="auto"]');
      await page.locator("#incList").scrollIntoViewIfNeeded();
      await check("Autonomie/Störungsmeldungen", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      // ab 2.48.0: Schalter für eigenen Korrekturablauf und eigene Recherche, ehrlicher Stand der Claude-Aufgabe
      await page.evaluate(() => {
        selbstLaden = async () => Object.assign(SELBST, { geladen: true, agent: true, korrekturAktiv: true, rechercheAktiv: false, fehler: "" });
      });
      await page.click('button[data-a="auto"]');
      await expect(page.locator("#claudeRoutineStand")).toBeVisible();
      await page.locator("#selbstSchalter").scrollIntoViewIfNeeded();
      await check("Autonomie/Eigene Weiterentwicklung", "#sheet");
      // ab 2.64: Funktionsprüfung der Internetrecherche (aufgeklappt, lange Schritttexte)
      await page.evaluate(() => (document.querySelector("#rechercheCheck").open = true));
      await expect(page.locator('#rechercheCheck [data-rf="ergebnis"]')).toBeVisible();
      await check("Autonomie/Funktionsprüfung Internetrecherche", "#sheet");
      // ab 2.63: Ablösung der Claude-Aufgaben mit Kriterien je Pflicht (offene Kriterien als lange Texte)
      await page.locator('#sheet [data-abl="wartung"]').scrollIntoViewIfNeeded();
      await check("Autonomie/Ablösung der Claude-Aufgaben", "#sheet");
      await page.click('#sheet button[data-a="close"]');
      // Datenkonflikt bei einem KI-Chat (ab 2.17): Titel, Nachricht, Zeitpunkt, Unterschiede
      await page.evaluate(async () => {
        const c = newChat("Ein recht langer Chattitel zur Wochenplanung mit vielen Wörtern");
        c.auto = false;
        const m = addMsg(c, { role: "assistant", text: "Eine lange Antwort der KI mit Empfehlungen für das nächste Meetup und mehreren Sätzen Text.", engine: "ki", actions: [{ id: "lx", type: "task.add", args: { title: "Fotos" }, title: "Aufgabe anlegen: „Fotos vom Treffen sortieren und auswählen“", lvl: 1, status: "erledigt" }] });
        S.conflicts.push({ id: "lc1", key: "chats:x", kind: "record", coll: "chats", ref: c.id, kept: clone(c), other: { ...clone(c), title: "Ganz anderer, ebenfalls recht langer Name für denselben Chat", updatedAt: c.updatedAt - 5 }, at: Date.now(), resolved: false });
        S.conflicts.push({ id: "lc2", key: "chatMsgs:x", kind: "record", coll: "chatMsgs", ref: m.id, kept: clone(m), other: { ...clone(m), text: "Abweichender Text", actions: [{ ...m.actions[0], status: "verworfen" }], updatedAt: m.updatedAt - 5 }, at: Date.now(), resolved: false });
        await save();
      });
      await nav(page, "more");
      await page.locator('[data-conflict="lc2"]').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-conflict="lc2"] .cf-diff')).toContainText("Auftrag");
      await check("Mehr/Datenkonflikte KI-Chat");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
    });

    test("Hintergrund-Agent (ab 2.19): Eingang mit langen Texten, Stufen, Bestätigung, Protokoll", async ({ page }, info) => {
      const g = await guard(page);
      // Beim Einrichten der Synchronisierung fragt die App den neuen Tresor ab: 404 („noch leer“) ist dort gewollt
      const n404 = [];
      page.on("response", (r) => r.status() === 404 && n404.push(r.url()));
      await page.addInitScript(() => ((window.VL_SYNC_URL = "http://127.0.0.1:4173"), (window.VL_AGENT_URL = "http://127.0.0.1:4173/agent")));
      await seed(page, { state: rich() });
      await page.evaluate(() => syncCreate());
      await page.evaluate(async () => fetch("/__agent-owner?add=" + (await hexOf("agent:" + (await syncCfg()).vid))));
      const lang = "Sehr langer Titel eines Vorgangs mit Fachbegriffen wie Synchronisierungs-Server-Erreichbarkeitsprüfung";
      for (const [i, o] of [
        [1, { area: "technik", titel: lang + " " + Math.random(), detail: "Empfehlung: " + "Worker prüfen und Protokoll ansehen. ".repeat(6), sev: 3, action: { type: "hinweis" } }],
        [2, { area: "email", titel: "Antwort an Kundin mit einem sehr langen Namen Beispielhausen-Musterfrau " + Math.random(), detail: "x".repeat(300), sev: 2, extern: true, action: { type: "email.entwurf", args: {} } }],
        [3, { area: "kundenservice", titel: "Absage, Storno oder Erstattung: „Sehr langer Betreff zur Veranstaltungsteilnahmeabsage am Wochenende“", detail: "E-Mail von privates Postfach (ungelesen).", sev: 2, extern: true, quelle: "email", due: Date.now() - 3600e3, idem: "email:layout" }],
      ])
        await page.evaluate(async (o) => fetch("/__agent-item", { method: "POST", body: JSON.stringify(o) }), o), void i;
      // ab 2.41: Auftrag mit langem Titel in der Warteschlange (App-Ausführung ruht, damit er offen angezeigt wird)
      await page.evaluate(async (t) => {
        await kvPut("auftrag-app-at", Date.now());
        const id = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
        await fetch("/__agent-auftrag", { method: "POST", body: JSON.stringify({ id, art: "ueberfaellige_aufgaben", titel: t }) });
      }, "Auftrag: " + lang);
      const found = {};
      const check = async (name) => {
        await page.waitForTimeout(200);
        const i = await issues(page, "#sheet");
        if (i.length) found[name] = i;
      };
      await nav(page, "more");
      await page.click('button[data-a="agent"]');
      await agentAktuell(page);
      await expect(page.locator("#agState")).toBeVisible();
      await expect(page.locator("#agLimitedUse")).toBeVisible(); // Offenlegung (ab 2.29.1), Zustand „nicht eingerichtet“
      await check("Hintergrund-Agent");
      // ab 2.36: alle Bereiche (Überwachung, E-Mail, Stufen, Kontingente, Protokoll) und technische Details aufgeklappt
      await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((d) => (d.open = true)));
      await expect(page.locator("#agAuf")).toBeVisible(); // ab 2.41: Aufträge und Zusammenfassung (Vorschau)
      await expect(page.locator("#agZf")).toBeVisible();
      await check("Hintergrund-Agent/alle Bereiche aufgeklappt");
      // ab 2.41.1: Bestätigung der Zusammenfassungs-Freigabe und Fehlerhinweis (nur Anzeige, nichts gesendet)
      await page.click('#agZf button[data-a="agZfFrei"]');
      await expect(page.locator("#agZfFrage")).toBeVisible();
      await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((d) => (d.open = true)));
      await page.locator("#agZfFrage").scrollIntoViewIfNeeded();
      await check("Hintergrund-Agent/Zusammenfassung freigeben – Bestätigung");
      await page.click('#agZfFrage button[data-a="agZfNein"]');
      await page.evaluate(() => ((AUF.zfFehler = zfFehlerText({ code: "netz" })), agentLocal()));
      await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((d) => (d.open = true)));
      await expect(page.locator("#agZfFehler")).toBeVisible();
      await page.locator("#agZfFehler").scrollIntoViewIfNeeded();
      await check("Hintergrund-Agent/Zusammenfassung – Fehlerhinweis");
      await page.evaluate(() => ((AUF.zfFehler = null), agentLocal()));
      await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((d) => (d.open = false)));
      // Zustand „nicht verbunden“: Offenlegung und Knopf „Google verbinden“ (ab 2.29.1)
      await page.evaluate(() => fetch("/__agent-google"));
      await page.click('#sheet button[data-a="close"]');
      await page.click('button[data-a="agent"]');
      await agentAktuell(page);
      await expect(page.locator('[data-a="agGoogle"]')).toBeVisible();
      await page.locator("#agLimitedUse").scrollIntoViewIfNeeded();
      await check("Hintergrund-Agent/E-Mail mit Datenschutzhinweis");
      // Zustände „Abrufversuch fehlgeschlagen“ und „Zugang widerrufen – erneute Verbindung erforderlich“ (ab 2.29.2 / Agent 1.3.3).
      // Nur die Antwort an diese Seite wird ergänzt (page.route) – der gemeinsame Testserver bleibt für parallele Tests unverändert.
      const lange = "HTTP 503 " + "Dienst vorübergehend nicht verfügbar ".repeat(3);
      for (const [name, email, sel] of [
        ["Fehlversuch", { bereit: true, verbunden: true, widerrufen: null, seit: Date.now() - 864e5, letzterAbruf: Date.now() - 3600e3, letzterFehlversuch: Date.now() - 60e3, fehler: lange }, "#agMailFehler"],
        ["widerrufen", { bereit: true, verbunden: false, widerrufen: Date.now() - 60e3, seit: Date.now() - 864e5, letzterAbruf: Date.now() - 3600e3, letzterFehlversuch: Date.now() - 60e3, fehler: "HTTP 400 invalid_grant" }, "#agMailWiderrufen"],
      ]) {
        await page.route("**/agent/v1/agent/status", async (route) => {
          const r = await route.fetch();
          const j = await r.json();
          await route.fulfill({ response: r, json: { ...j, email } });
        });
        await page.click('#sheet button[data-a="close"]');
        await page.click('button[data-a="agent"]');
        await agentAktuell(page);
        await expect(page.locator(sel)).toBeVisible();
        await page.locator("#agMail").scrollIntoViewIfNeeded();
        await check("Hintergrund-Agent/E-Mail " + name);
        await page.unroute("**/agent/v1/agent/status");
      }
      // Karte „Webseite“ (ab 2.30.0) mit Prüfergebnis und langem Hinweis auf eine neue Hauptadresse
      await page.route("**/agent/v1/agent/status", async (route) => {
        const r = await route.fetch();
        const j = await r.json();
        await route.fulfill({ response: r, json: { ...j, webseite: { url: "https://vivalink-webseite.hidden-art-0326.workers.dev/", pruefung: { at: Date.now(), sicherheit: ["kein_hsts", "kein_nosniff", "kein_rahmenschutz", "keine_referrer_policy", "keine_csp", "http_ohne_weiterleitung"], inhalt: ["keine_sitemap", "keine_kanonische_adresse"], technik: [], defekt: [{ pfad: "/kontakt.html", status: 404 }], links: 6, hauptadresse: { host: "www.vivalink-sehr-lange-beispieldomain.example", url: "https://www.vivalink-sehr-lange-beispieldomain.example/" } } } } });
      });
      await page.click('#sheet button[data-a="close"]');
      await page.click('button[data-a="agent"]');
      await agentAktuell(page);
      await mehrGruppe(page, "agUeb");
      await expect(page.locator("#agWebPruef")).toBeVisible();
      await page.locator("#agWebseite").scrollIntoViewIfNeeded();
      await check("Hintergrund-Agent/Webseite");
      await page.unroute("**/agent/v1/agent/status");
      // ab 2.42.0: Selbstständigkeit (Kennzahlen), Eingang geordnet (lange Gründe) und Knopf für Benachrichtigungen
      await page.route("**/agent/v1/agent/status", async (route) => {
        const r = await route.fetch();
        await route.fulfill({ response: r, json: { ...(await r.json()), push: { bereit: true } } });
      });
      await page.route("**/agent/v1/agent/auftraege", async (route) => {
        const r = await route.fetch();
        const j = await r.json();
        if (!j.autonomie) return route.fulfill({ response: r, json: j });
        // ab 2.48.0: 7-Tage-Messung mit langen Gründen (Umbruch prüfen)
        const messung = { laeuft: true, beginn: "2026-12-17", tag: 4, abgeschlossen: false, echt: { selbstErledigt: 12, kiAnalysenOk: 31, kiAnalysenFehl: 2, kiFehlerKlassen: { zeitueberschreitung: 1, ungueltige_antwort: 1 }, claudeRueckgriffe: 1, claudeGruende: { recherche_ohne_freigabe: 1, ki_nicht_ausreichend_fuer_codekorrektur: 1 }, stoerungenSelbstBehoben: 2, serverReparaturen: 3, serverReparaturenWirksam: 2, korrekturenVorbereitet: 1, korrekturenFehlgeschlagen: 1, wirkungBelegt: 1, eingriffe: 2, kiNeurons: 14876, actionsMinuten: 38 }, routine: { routineErledigt: 96 }, simuliert: { simuliertErledigt: 4 }, jeTag: [], beginnAt: "2026-12-16T23:31:07.000Z", auswertung: { fertig: true, von: "2026-12-16", bis: "2026-12-22", endetAm: "2026-12-23T23:31:07.000Z", sichten: { kalender: { echt: { selbstErledigt: 11, eingriffe: 2, wirkungBelegt: 1, korrekturenVorbereitet: 1 }, routineGesamt: 90, simuliertGesamt: 4 }, vollstaendig: { echt: { selbstErledigt: 12, eingriffe: 2, wirkungBelegt: 1, korrekturenVorbereitet: 1 }, routineGesamt: 96, simuliertGesamt: 4 } }, tageMitDaten: 6, tageOhneDaten: 1, bewertung: [{ art: "hinweis", t: "1 von 7 Tagen ohne Aufzeichnung – dort ist die Leistung unbekannt, nicht 0.", grundlage: "x" }, { art: "schluss", t: "1 Rückgriff(e) auf Claude – Gründe: recherche ohne freigabe 1, ki nicht ausreichend fuer codekorrektur 1.", grundlage: "x" }], hinweis: "Fester Zeitraum ab Messbeginn; nur echte Arbeit bewertet; Routine und Simulation getrennt; keine Hochrechnung, geschätzte Zeiten sind keine Messung." } }; // ab 2.54: feste Auswertung
        // ab 2.58: fortlaufende Wochen nach dem festen Zeitraum (lange Zeilen, Umbruch prüfen)
        messung.fortlaufend = [
          { woche: 1, von: "2026-12-24", bis: "2026-12-30", fertig: true, tageOhneDaten: 1, echt: { selbstErledigt: 3, kiAnalysenOk: 7, kiAnalysenFehl: 0, claudeRueckgriffe: 0, eingriffe: 1, wirkungBelegt: 0 }, routineGesamt: 96, simuliertGesamt: 12 },
          { woche: 2, von: "2026-12-31", bis: "2027-01-06", fertig: false, tageOhneDaten: 0, echt: { selbstErledigt: 1, kiAnalysenOk: 2, kiAnalysenFehl: 1, claudeRueckgriffe: 0, eingriffe: 0, wirkungBelegt: 0 }, routineGesamt: 30, simuliertGesamt: 4 },
        ];
        await route.fulfill({ response: r, json: { ...j, messung, eingang: { ersetzt: 4, unterschied: "Eingang = offene Vorgänge für dich (Hinweise, Nachrichten, Belege, Vorlagen; verfallen nach 14 Tagen ohne Entscheidung). Warteschlange = Aufträge, die der Agent selbst noch bearbeitet. 0 Aufträge heißt: alles bearbeitet – die Ergebnisse liegen im Eingang.", kurz: "17 offen (6 entscheidung, 4 extern, 3 claude, 3 eigen, 1 sonstiges), 2 doppelte zusammengeführt, 5 länger als 14 Tage offen", klassen: { entscheidung: 6, extern: 4, claude: 3, eigen: 3, sonstiges: 1 }, aeltesteTage: { entscheidung: 21, extern: 9 }, warum: { entscheidung: "wartet auf deine Entscheidung oder Freigabe", extern: "externe Nachricht – Antwort oder Bearbeitung nur durch dich", claude: "Ergebnis von Claude – zur Kenntnis oder Übernahme", eigen: "Hinweis des Agenten – erledigt sich, sobald die Ursache behoben ist", sonstiges: "Meldung der Überwachung oder manuell angelegt" } } } });
      });
      await page.click('#sheet button[data-a="close"]');
      await page.click('button[data-a="agent"]');
      await agentAktuell(page);
      await page.evaluate(() => auftraegeLaden().then(() => agentLocal()));
      await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((d) => (d.open = true)));
      await expect(page.locator("#agAutonomie")).toBeVisible();
      await expect(page.locator("#agEingangAnalyse")).toBeVisible();
      await expect(page.locator("#agPush")).toBeVisible();
      await page.locator("#agAutonomie").scrollIntoViewIfNeeded();
      await check("Hintergrund-Agent/Selbstständigkeit");
      await expect(page.locator("#agMessung")).toBeVisible();
      await page.locator("#agMessung").scrollIntoViewIfNeeded();
      await expect(page.locator("#agMessAusw")).toBeVisible();
      await check("Hintergrund-Agent/Messung Echtbetrieb");
      // ab 2.55: zwei Sichten des Messzeitraums
      await expect(page.locator("#agMessSichten")).toBeVisible();
      await page.locator('#agMessSichten [data-messsicht="vollstaendig"]').scrollIntoViewIfNeeded();
      await check("Hintergrund-Agent/Messung zwei Sichten");
      // ab 2.58: fortlaufende Wochen und Abgrenzung der Zählungen
      await expect(page.locator('#agMessFortlaufend li[data-woche="2"]')).toContainText("läuft – kein Endwert");
      await page.locator("#agMessAbgrenzung").scrollIntoViewIfNeeded();
      await check("Hintergrund-Agent/Messung fortlaufend und Abgrenzung");
      await page.locator("#agMessFortlaufend").scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("messung-fortlaufend-2580.png"), fullPage: false });
      await expect(page.locator("#agEingangUnterschied")).toBeVisible();
      await expect(page.locator("#agEingangErsetzt")).toContainText("4 ältere technische Stände");
      await page.locator("#agEingangAnalyse").scrollIntoViewIfNeeded();
      await check("Hintergrund-Agent/Eingang geordnet und Benachrichtigungen");
      await page.screenshot({ path: info.outputPath("eingang-2580.png"), fullPage: false });
      await page.unroute("**/agent/v1/agent/status");
      await page.unroute("**/agent/v1/agent/auftraege");
      await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((d) => (d.open = false)));
      await mehrGruppe(page, "agStufen");
      await page.selectOption("#agLv-technik", "3"); // Außenbereiche seit der Richtlinie höchstens Stufe 2
      await page.click('button[data-a="agLevels"]');
      await expect(page.locator("#agConfirm")).toBeVisible();
      await check("Hintergrund-Agent/Bestätigung");
      await page.click('button[data-a="agCancel"]');
      await mehrGruppe(page, "agProt");
      await page.click('button[data-a="agLog"]');
      await expect(page.locator("#agLogBox")).not.toBeEmpty();
      await check("Hintergrund-Agent/Protokoll");
      await expect(page.locator("#agKs")).toBeVisible();
      await page.locator('[data-a="agKs"]').first().click();
      await expect(page.locator("#mlKs")).toBeVisible();
      await check("Kundenservice/Antwortgerüst");
      expect(found).toEqual({});
      expect(n404.filter((u) => !/\/v1\/vault\/[0-9a-f]{32}$/.test(u))).toEqual([]);
      expect(g.errors.filter((e) => !/status of 404/.test(e) || n404.length === 0)).toEqual([]);
    });

    test("Entscheidungen (ab 2.31): Liste, Vorlage mit Szenarien, Warnungen und Empfehlung, langes Formular", async ({ page }) => {
      const g = await guard(page);
      const s = rich();
      s.fin = [{ id: "fl-st", art: "stand", betrag: 1234.56, datum: "2026-02-01", kat: "Geschäftskonto", plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1 }];
      const lang = "Veranstaltungsraumvermietungsgesellschaftsvertrag";
      s.dec = [
        {
          id: "dl-1",
          titel: "Sehr lange Entscheidungsfrage über ein zweites Meetup-Format mit " + lang,
          frage: "Soll ab Februar ein zweites Format starten, obwohl die Auslastung noch schwankt?",
          status: "offen",
          kriterien: [{ n: "Wirkung auf Teilnehmende und Gemeinschaft", g: 5 }, { n: lang, g: 3 }, { n: "Risiko", g: 2 }, { n: "Zeitaufwand", g: 4 }, { n: "Passt zur Marke", g: 1 }],
          optionen: [
            { n: "Nichts ändern", p: [2, 5, 5, 5, 3], einmalig: 0, monatlich: 0, ertrag: { v: 0, e: 0, g: 0 }, umkehr: 1, risiko: "" },
            { n: "Zweites Format mit " + lang, p: [5, 2, 3, 2, 5], einmalig: 123456.78, monatlich: 9876.54, ertrag: { v: 50, e: 25000, g: 99999.99 }, umkehr: 3, risiko: "Sehr langes Risiko: " + lang + " mit Mindestlaufzeit" },
            { n: "Kooperation", p: [4, 4, 4, 4, 4], einmalig: 100, monatlich: 10, ertrag: { v: 20, e: 60, g: 100 }, umkehr: 2, risiko: "" },
          ],
          prognose: { text: "Mehr Anmeldungen", kennzahl: "reg_total", erwartet: 120, bis: "2026-09-01" },
          pruefAm: "2026-09-01",
          erstellt: "2026-01-01",
          updatedAt: 1,
        },
      ];
      await seed(page, { state: s });
      const found = {};
      const check = async (name) => {
        await page.waitForTimeout(150);
        const i = await issues(page, "#sheet");
        if (i.length) found[name] = i;
      };
      await nav(page, "more");
      await page.click('button[data-a="dec"]');
      await expect(page.locator("#decQuote")).toBeVisible();
      await check("Entscheidungen");
      await page.click('button[data-a="decOpen"]');
      await expect(page.locator("#decEmpf")).toBeVisible();
      await check("Entscheidungen/Vorlage");
      await page.click('button[data-a="decEdit"]');
      await expect(page.locator("#decTitel")).toBeVisible();
      await check("Entscheidungen/Formular");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
      expect(g.external).toEqual([]);
    });

    test("Lage und Fristen (ab 2.32): Lagebild, gruppierte Fristen mit langen Titeln, wiederkehrende Aufgabe im Formular", async ({ page }) => {
      const g = await guard(page);
      const s = rich();
      const lang = "Veranstaltungsraumvermietungsgesellschaftsvertragsverlängerung";
      const r = (o) => ({ plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
      s.fin = [
        r({ id: "fl-st", art: "stand", betrag: 123456.78, datum: "2026-02-01", kat: "Geschäftskonto" }),
        r({ id: "fl-sw", art: "ausgabe", betrag: 1234.56, datum: "2025-10-05", kat: "Honorare und Personal", rhythmus: "monat", text: "Sehr lange Zahlung " + lang }),
        r({ id: "fl-p", art: "einnahme", betrag: 98765.43, datum: "2026-03-20", kat: "Kooperationen", plan: true, text: lang }),
      ];
      s.tasks.push({ id: "t-rep", title: "Wöchentlicher Abgleich " + lang, prio: "hoch", area: "Organisation", due: "2026-02-25", after: "", done: false, rep: "woche", updatedAt: 1 });
      s.dec = [{ id: "dl-1", titel: "Entscheidung " + lang, frage: "", status: "entschieden", kriterien: [{ n: "Wirkung", g: 3 }], optionen: [{ n: "A", p: [3] }, { n: "B", p: [2] }], gewaehlt: 0, prognose: {}, pruefAm: "2026-03-05", erstellt: "2026-01-01", updatedAt: 1 }];
      await seed(page, { state: s });
      await page.evaluate((lang) => {
        AGENT.items = [{ id: "ag1", status: "offen", titel: "Kundenanfrage: " + lang + " mit sehr langem Betreff ohne Leerzeichen", sev: 3, due: Date.now() - 864e5, extern: true, quelle: "email" }];
      }, lang);
      const found = {};
      const check = async (name) => {
        await page.waitForTimeout(150);
        const i = await issues(page, "#sheet");
        if (i.length) found[name] = i;
      };
      await nav(page, "more"); // ab 2.36: Werkzeuge nur unter „Mehr“
      await page.click('button[data-a="lage"]');
      await expect(page.locator("#lageBild")).toBeVisible();
      await expect(page.locator("#lage-ueber")).toBeVisible();
      await check("Lage und Fristen");
      await page.click('#lage-ueber [data-id="editTask:t-rep"]');
      await expect(page.locator("#t-rep")).toHaveValue("woche");
      await check("Lage und Fristen/Aufgabe");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
      expect(g.external).toEqual([]);
    });

    test("Monatsabschluss, Belege und Wochenplan (ab 2.33): lange Texte, große Beträge, Formular", async ({ page }) => {
      const g = await guard(page);
      const s = rich();
      const lang = "Veranstaltungsraumvermietungsgesellschaftsvertragsverlängerung";
      const r = (o) => ({ plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
      s.fin = [
        r({ id: "fl-st", art: "stand", betrag: 123456.78, datum: "2026-01-01", kat: "Geschäftskonto" }),
        r({ id: "fl-sw", art: "ausgabe", betrag: 1234.56, datum: "2025-10-05", kat: "Honorare und Personal", rhythmus: "monat", text: lang }),
        r({ id: "fl-e", art: "einnahme", betrag: 98765.43, datum: "2026-02-20", kat: "Meetup-Tickets" }),
        r({ id: "fl-r", art: "ausgabe", betrag: 45678.9, datum: "2026-02-21", kat: "Location und Raummiete" }),
        r({ id: "fl-s", art: "ausgabe", betrag: 12.5, datum: "2026-02-22", kat: "Sonstige Ausgaben" }),
        r({ id: "fl-p", art: "ausgabe", betrag: 250000, datum: "2026-02-25", kat: "Marketing", plan: true }),
      ];
      s.belege = [{ id: "bl-1", quelle: "email", ref: "ag-1", titel: "Rechnung " + lang + " ohne Leerzeichen", von: "sehr-lange-absender-domain-eines-lieferanten.example.com", kategorie: "mahnung", datum: "2026-02-10", zustand: "entwurf", updatedAt: 1 }];
      s.tasks.push({ id: "t-wp", title: "Planung " + lang, prio: "hoch", area: "Organisation", due: "2026-03-03", after: "", done: false, min: 300, updatedAt: 1 });
      await seed(page, { state: s });
      const found = {};
      const check = async (name) => {
        await page.waitForTimeout(150);
        const i = await issues(page, "#sheet");
        if (i.length) found[name] = i;
      };
      await nav(page, "more");
      await page.click('button[data-a="fin"]');
      await page.click('#sheet button[data-a="mab"]');
      await expect(page.locator("#mabZahlen")).toBeVisible();
      await check("Monatsabschluss");
      await page.click('#sheet button[data-a="belege"]');
      await expect(page.locator(".belegitem").first()).toBeVisible();
      await check("Belege");
      await page.click('#sheet button[data-a="belEdit"]');
      await expect(page.locator("#belBetrag")).toBeVisible();
      await check("Belege/Formular");
      await page.click('#sheet button[data-a="belege"]');
      await page.click('#sheet button[data-a="fin"]');
      await page.click('#sheet button[data-a="close"]');
      await nav(page, "more"); // ab 2.36: Werkzeuge nur unter „Mehr“
      await page.click('button[data-a="wp"]');
      await expect(page.locator("#wpKopf")).toBeVisible();
      await check("Wochenplan");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
      expect(g.external).toEqual([]);
    });

    test("Stripe und Besucherzahlen (ab 2.34): große Beträge, Auffälligkeiten, Monatsabschluss mit Stripe", async ({ page }) => {
      const g = await guard(page);
      await seed(page, { state: rich() });
      await page.evaluate(() => {
        const t = today(),
          now = Date.now();
        const s = (ein) => ({ eur: { eingaenge: ein, gebuehren: 12345.67, erstattungen: 9876.54, auszahlungen: 123456.78, sonstiges: 0, netto: ein - 22222.21, anzahl: 999 }, usd: { eingaenge: 1, gebuehren: 0, erstattungen: 0, auszahlungen: 0, sonstiges: 0, netto: 1, anzahl: 1 } });
        const tage = [];
        for (let i = 60; i >= 1; i--) tage.push({ datum: addDays(t, -i), besuche: i === 1 ? 987654 : 1200 + (i % 5), aufrufe: 5000, leer: false });
        AGD = { at: now, error: null, d: { stripe: { test: true, monate: [{ monat: ym(t), at: now - 40 * 3600e3, final: false, vollstaendig: false, test: true, summen: s(987654.32) }, { monat: ymAdd(ym(t), -1), at: now, final: true, vollstaendig: true, test: true, summen: s(876543.21) }], guthaben: { at: now, verfuegbar: { eur: 1234567.89 }, ausstehend: { eur: 7654321.09 } } }, web: { bis: addDays(t, -1), tage } } };
      });
      const found = {};
      const check = async (name) => {
        await page.waitForTimeout(150);
        const i = await issues(page, "#sheet");
        if (i.length) found[name] = i;
      };
      await nav(page, "more");
      await page.click('button[data-a="dat"]');
      await expect(page.locator("#datWeb .webanom").first()).toBeVisible();
      await check("Stripe und Besucherzahlen");
      await page.click('#sheet button[data-a="mab"]');
      await expect(page.locator("#mabStripe")).toBeVisible();
      await check("Monatsabschluss mit Stripe");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
      expect(g.external).toEqual([]);
    });

    test("Finanzen (ab 2.21): Übersicht, Prognose, lange Texte, Formular, CSV-Vorschau", async ({ page }, info) => {
      const g = await guard(page);
      const s = rich();
      const r = (o) => ({ plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
      s.fin = [
        r({ id: "fl-st", art: "stand", betrag: 123456.78, datum: "2026-02-01", kat: "Geschäftskonto" }),
        r({ id: "fl-sw", art: "ausgabe", betrag: 1234.56, datum: "2025-10-05", kat: "Honorare und Personal", rhythmus: "monat", text: "Ein sehr langer Buchungstext mit Fachbegriffen wie Veranstaltungsraumvermietungsgesellschaft und weiteren Angaben" }),
        r({ id: "fl-e", art: "einnahme", betrag: 98765.43, datum: "2026-01-20", kat: "Kooperationen" }),
        r({ id: "fl-p", art: "ausgabe", betrag: 250000, datum: "2026-05-01", kat: "Location und Raummiete", plan: true }),
      ];
      await seed(page, { state: s });
      const found = {};
      const check = async (name) => {
        await page.waitForTimeout(150);
        const i = await issues(page, "#sheet");
        if (i.length) found[name] = i;
      };
      await nav(page, "more");
      await page.click('button[data-a="fin"]');
      await expect(page.locator("#finOver")).toBeVisible();
      await check("Finanzen");
      // ab 2.64: Rahmen aus eigener Datenrecherche (Wirtschaftslage), aufgeklappt
      await page.evaluate(() => {
        wissenAktualisieren({ wissen: [{ art: "wirtschaftslage", at: Date.now() - 864e5, quelle: "recherche", zusammenfassung: "Wirtschaftslage für die Finanzplanung (künstliche Testwerte): Inflation 9,9 % [Eurostat · belegt · Stand 2099-01 · abgerufen 2099-02-01]; Einlagezins 9,9 % [EZB · belegt].", befunde: ["[fakt] Inflation (Testwert) 9,9 % {Eurostat · belegt · Stand 2099-01}"], vorschlaege: [], quellen: ["https://example.invalid/eurostat/sehr/langer/pfad/zur/reihe", "https://example.invalid/ezb"] }], offen: [] });
        finSheet();
        document.querySelector("#finRahmen").open = true;
      });
      await check("Finanzen/Rahmen Wirtschaftslage");
      await page.locator("#finRahmen").scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("finanzen-rahmen-264.png"), fullPage: false });
      await page.click('button[data-a="finNew"][data-v="ausgabe"]');
      await expect(page.locator("#finBetrag")).toBeVisible();
      await check("Finanzen/Formular");
      await page.click('button[data-a="finBack"]');
      await page.click('button[data-a="finCsv"]');
      await page.fill("#finCsvText", "Buchungstag;Betrag;Verwendungszweck\n01.03.2026;-12,50;" + "Sehr langer Verwendungszweck ".repeat(8));
      await page.click('button[data-a="finCsvCheck"]');
      await expect(page.locator("#finCsvRes")).toBeVisible();
      await check("Finanzen/CSV");
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
      expect(g.external).toEqual([]);
    });

    test("Ab 2.40: Darstellungsvergleich auf der Startseite, Chat mit Handlungsschwerpunkten, Nutzerplan mit Rechercheauftrag, Ort-Vorlage", async ({ page }, info) => {
      const g = await guard(page);
      await seed(page, { state: rich() });
      await fill(page);
      const found = {};
      const chk = async (name, sel) => {
        await page.waitForTimeout(150);
        const i = await issues(page, sel);
        if (i.length) found[name] = i;
      };
      await page.evaluate(() => {
        S.meetup = { date: addDays(today(), 9), place: "", goal: "" };
        S.memory.push({ id: "l40", cat: "Strategie", title: "Startregion", text: "Vivalink startet zuerst in Musterstadt (Testangabe).", status: "confirmed", date: today(), active: true, createdAt: 1, updatedAt: 1 });
        FIND_MEMO = null;
        return save().then(() => render());
      });
      // Vergleichszeilen unter dem echten Titel
      await nav(page, "home");
      await page.evaluate(() => dsVergleich(document));
      await expect(page.locator("#dsVergleich .dsv")).toHaveCount(5);
      await chk("Startseite/Darstellungsvergleich", "#app");
      await page.click('[data-a="dsEnde"]');
      // Lange lokale Antworten mit Vorlage-Block (Rechercheauftrag) im Chat
      await nav(page, "ai");
      await page.click('button[data-a="chatNew"]');
      for (const q of ["Was sind aktuell die fünf wichtigsten Maßnahmen für Vivalink, warum sind sie wichtig und welche davon kannst du vollständig selbstständig erledigen?", "Wie kann Vivalink die ersten echten Nutzer in Musterstadt gewinnen? Entwickle einen konkreten Plan mit begrenztem Budget."]) {
        await page.fill("#chatIn", q);
        await page.click('button[data-a="chatSend"]');
        await page.waitForTimeout(400);
      }
      await expect(page.locator(".cb-vorlage").first()).toBeVisible();
      await chk("Chat/Schwerpunkte und Nutzerplan", "#app");
      if (!(await bottomClear(page))) found["Chat/Aktionsleiste"] = ["letzter Inhalt unter der Navigationsleiste"];
      await page.screenshot({ path: info.outputPath("chat-2400.png"), fullPage: false });
      // Entscheidungsvorlage „Meetup-Ort“ (aus der vorbereiteten Lösung)
      await page.evaluate(() => {
        S.dec = S.dec || [];
        S.dec.push(cleanDec(spDecAusVorlage(spVorlageOrt(S))));
        return save();
      });
      await nav(page, "more");
      await page.click('button[data-a="dec"]');
      await page.click('button[data-a="decOpen"]');
      await expect(page.locator("#decEmpf")).toBeVisible();
      await chk("Entscheidungen/Ort-Vorlage", "#sheet");
      await page.screenshot({ path: info.outputPath("ort-2400.png"), fullPage: false });
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
    });

    test("Ab 2.45: KI-Vorschläge gebündelt, Entscheidung mit Claude-Recherche, Lagebild-Momentaufnahme mit Entlastung, Konflikt mit neuestem Stand, Eingang gegliedert", async ({ page }, info) => {
      const g = await guard(page);
      await seed(page, { state: rich() });
      await fill(page);
      const found = {};
      const chk = async (name, sel) => {
        await page.waitForTimeout(150);
        const i = await issues(page, sel);
        if (i.length) found[name] = i;
      };
      await page.evaluate(async () => {
        const now = Date.now();
        const it = (n, title, extra) => ({ n, title, prio: "mittel", area: "Ziele", due: "", why: "Begründung mit etwas längerem Text zur Prüfung der Darstellung auf dem iPhone", after: null, decision: false, dup: null, ...extra });
        S.tasks.push({ id: "vt", title: "Sponsoren für das Frühjahr ansprechen", prio: "mittel", area: "Ziele", due: "", done: false, createdAt: now, updatedAt: now });
        PROPOSALS = [
          { id: "w3", at: now, items: [it(1, "Ort für das nächste Meetup in der Startregion festlegen", { prio: "hoch" }), it(2, "Einladungsrunde für das nächste Meetup mit sehr langem Titel starten"), it(3, "Sponsoren für das Frühjahr ansprechen"), it(4, "Instagram-Beitrag zur Ankündigung vorbereiten"), it(5, "Rückmeldungen der Teilnehmenden auswerten"), it(6, "Kooperationspartner in der Region recherchieren"), it(7, "Ablaufplan für den Abend schreiben")] },
          { id: "w2", at: now - 7 * 864e5, items: [it(1, "Instagram-Reel zur Location planen")] },
        ];
        S.memory.push({ id: "l45", cat: "Strategie", title: "Startregion", text: "Vivalink startet zuerst in Musterstadt (Testangabe).", status: "confirmed", date: today(), active: true, createdAt: 1, updatedAt: 1 });
        S.meetup = { date: addDays(today(), 9), place: "", goal: "", updatedAt: now - 864e5, revs: [now - 6 * 864e5] };
        AUF_WISSEN = { at: now, liste: [{ art: "meetup_ort", region: "Musterstadt", at: now - 864e5, auftrag: "abcd1234", zusammenfassung: "Drei Ortsarten in der Region eignen sich für ein erstes Treffen (Testdaten, keine echten Orte).", befunde: ["Ruhige Räume mit Tischen sind gefragt (Test)", "Kostenlose Vereinsräume sind oft Wochen im Voraus belegt (Test)"], vorschlaege: [{ titel: "Spielecafé Beispiel mit langem Namen", begruendung: "Spielfläche vorhanden (Test)" }, { titel: "Vereinsraum Beispiel", begruendung: "kostenlos (Test)" }], quellen: ["https://example.invalid/eine-sehr-lange-quelle-ohne-umbruch-zur-pruefung-der-darstellung", "https://example.invalid/b"] }], laufend: [] };
        S.dec = S.dec || [];
        S.dec.push(cleanDec(spDecAusVorlage(spVorlageOrt(S))));
        S.conflicts.push({ id: "cf45", kind: "record", coll: "meetup", ref: "meetup", kept: { date: addDays(today(), -6), place: "", goal: "", updatedAt: now - 6 * 864e5 }, other: { date: addDays(today(), 2), place: "Testort mit längerem Namen", goal: "", updatedAt: now - 2 * 864e5 }, at: now - 2 * 864e5, resolved: false });
        FIND_MEMO = null;
        await save();
        render();
      });
      // KI-Vorschläge: wichtigste vorn, Rest eingeklappt
      await nav(page, "home");
      await page.locator('#decide [data-a="propOpen"]').click();
      await expect(page.locator("#propAktiv")).toBeVisible();
      await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((x) => (x.open = true)));
      await chk("KI-Vorschläge gebündelt", "#sheet");
      await page.screenshot({ path: info.outputPath("vorschlaege-2450.png"), fullPage: false });
      await page.evaluate(() => close());
      // Entscheidung mit vorhandener Claude-Recherche
      await nav(page, "more");
      await page.click('button[data-a="dec"]');
      await page.click('button[data-a="decOpen"]');
      await expect(page.locator("#decWissen")).toBeVisible();
      await page.evaluate(() => document.querySelectorAll("#sheet details").forEach((x) => (x.open = true)));
      await chk("Entscheidung/Claude-Recherche", "#sheet");
      await page.screenshot({ path: info.outputPath("entscheidung-recherche-2450.png"), fullPage: false });
      await page.evaluate(() => close());
      // Datenkonflikt mit neuestem Stand
      await nav(page, "more");
      await expect(page.locator(".cf-neu").first()).toBeVisible();
      await chk("Mehr/Konflikt mit neuestem Stand", "#app");
      // Agent: Eingang gegliedert, Sicherheitshinweise zusammengeführt, Aufträge mit veraltetem Lagebild und Entlastung
      await page.evaluate(() => {
        window.VL_AGENT_URL = "http://127.0.0.1:9/agent";
        const now = Date.now();
        AUF.daten = { offen: [{ id: "x1", titel: "Ort für das erste Treffen finden (Recherche)", status: "wartet", statusName: "wartet", typ: "test", created: now, ausfuehrer: "agent" }], zuletzt: [], metrik7: {}, lagebild: { at: now - 30 * 3600e3, kurz: "17 offene Vorgänge, 2 Aufträge, Eingang 18 (Testdaten mit längerem Text zur Prüfung)" }, wissen: [], autonomie: { tage7: { selbstErledigt: 1, routineErledigt: 5, claudeDelegiert: 1, claudeErfolgreich: 1, stufen: { vorbereitung: 2, belegteWirkung: 0 }, test: { erfolgreich: 9 }, uebersprungen: 1, fehlgeschlagen: 0 } } };
        AUF.at = now;
        AGENT.status = { einstellungen: { notaus: false, levels: {} }, bereiche: {}, stufen: [], stufenGrenze: 3, letzterLauf: now, gesundheit: { ok: true, checks: [] }, kontingent: { req: 1, writes: 1, runs: 1, exec: 0, grenzen: { anfragen: 2000, schreiben: 500, kostenlos: 100000 } }, aktionen: {}, auftraege: { offen: 1 } };
        const web = (id, n, t) => ({ id, status: "offen", sev: 1, titel: "Sicherheit der Webseite verbessern: Startseite (" + n + ")", detail: "Kopfzeilen fehlen (Test)", created: now - t * 864e5, area: "technik", action: { type: "hinweis" } });
        AGENT.items = [web("w1", 4, 6), web("w2", 3, 1), { id: "r1", status: "offen", sev: 1, titel: "Rechnung oder Beleg: „Invoice #4711 mit längerem Betreff zur Prüfung“", detail: "E-Mail von shop.example.invalid", quelle: "email", extern: true, created: now, area: "email" }, { id: "m1", status: "offen", sev: 2, titel: "Anfrage: Teilnahme am nächsten Meetup", detail: "E-Mail von person.example.invalid", quelle: "email", extern: true, created: now, area: "email" }];
        AGENT.recent = [];
        AGENT.at = now;
        agentPaint("", false);
        document.querySelectorAll("#sheet details").forEach((x) => (x.open = true));
      });
      await expect(page.locator("#agEinSum")).toBeVisible();
      await expect(page.locator("#agLagebildStand")).toBeVisible();
      await expect(page.locator("#agEntlastung")).toBeVisible();
      await chk("Agent/Eingang gegliedert, Lagebild, Entlastung", "#sheet");
      await page.screenshot({ path: info.outputPath("eingang-2450.png"), fullPage: false });
      await page.locator("#agLagebild").scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("lagebild-2450.png"), fullPage: false });
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
    });

    test("Ab 2.46: Überblick, 10 Kennzahlen, Entlastung mit großen Zahlen, Markenprofil (Anmeldeweg, Uhrzeit, Reels), Beitrag Termin, Überarbeitungen, Entscheidungsarten", async ({ page }, info) => {
      const g = await guard(page);
      await seed(page, { state: rich() });
      await fill(page);
      const found = {};
      const chk = async (name, sel) => {
        await page.waitForTimeout(150);
        const i = [...(await issues(page, sel)), ...(await zahlenUndFelder(page, sel))];
        if (i.length) found[name] = i;
      };
      await page.evaluate(async () => {
        S.studio.brand = { ...S.studio.brand, region: "Musterstadt", signup: "Registrierung über die Test-Website mit längerem Text", signupStatus: "offen", colorsConfirmed: true };
        S.studio.posts.push(makePost({ date: addDays(today(), 4), time: "18:30", pillar: "tipps", type: "einzelbild", title: "Ruhiger Abend mit sehr langem internen Titel zur Prüfung", slides: [{ template: "frage", title: "Frage" }], caption: "Ein ruhiger Abend in kleiner Runde ist oft der beste Anfang für gute Gespräche. Registrierung über die Test-Website mit längerem Text." }, "ki"));
        S.tasks.push({ id: "l46", title: "Umsatzsteuer-Voranmeldung beim Finanzamt abgeben – sehr langer Titel zur Prüfung", prio: "hoch", area: "Finanzen", due: addDays(today(), 3), done: false, updatedAt: 1 });
        ACTIONS = Array.from({ length: 250 }, (_, i) => ({ at: Date.now() - i * 1000, name: i % 2 ? "kat.entwuerfe" : "snapshot.auto", by: "auto", ok: true, detail: "(1 geändert)" }));
        await save();
        render();
      });
      await nav(page, "home");
      await expect(page.locator('#decide [data-art="info"]')).toBeVisible();
      await chk("Start/Entscheidungen mit Art", "#app");
      // Markenprofil: Anmeldeweg mit Stand, Uhrzeit und Reels nebeneinander
      await nav(page, "studio");
      await expect(page.locator("#stRevisionen")).toBeVisible();
      await chk("Insta/Überarbeitungen", "#app");
      await page.click('button[data-a="stBrand"] >> nth=0');
      await expect(page.locator("#bp-signupst")).toBeVisible();
      await chk("Markenprofil", "#sheet");
      await page.screenshot({ path: info.outputPath("markenprofil-2460.png"), fullPage: true });
      await page.evaluate(() => close());
      // Beitrag: Termin (Datum und Uhrzeit)
      await page.evaluate(() => postSheet(S.studio.posts.find((p) => p.title.startsWith("Ruhiger Abend")).id));
      await page.click('#sheet [data-a="stTab"][data-id="termin"]');
      await expect(page.locator("#pe-time")).toBeVisible();
      await chk("Beitrag/Termin", "#sheet");
      await page.evaluate(() => close());
      // Aufgabe mit Einordnung
      await page.evaluate(() => taskForm(S.tasks.find((x) => x.id === "l46")));
      await expect(page.locator("#t-art")).toBeVisible();
      await chk("Aufgabe/Einordnung", "#sheet");
      await page.evaluate(() => close());
      // Agent: Überblick, Entlastung (große Zahlen), 10 Kennzahlen
      await page.evaluate(() => {
        window.VL_AGENT_URL = "http://127.0.0.1:9/agent";
        const now = Date.now();
        AUF.daten = { offen: [], zuletzt: [], metrik7: {}, lagebild: null, wissen: [], autonomie: { tage7: { selbstErledigt: 12, routineErledigt: 1250, claudeDelegiert: 3, claudeErfolgreich: 2, stufen: { vorbereitung: 4, belegteWirkung: 1 }, test: { erfolgreich: 250 }, uebersprungen: 1, fehlgeschlagen: 0, manuell: 2 } } };
        AUF.at = now;
        AGENT.status = { einstellungen: { notaus: false, levels: {} }, bereiche: {}, stufen: [], stufenGrenze: 3, letzterLauf: now, gesundheit: { ok: true, checks: [] }, kontingent: { req: 1, writes: 1, runs: 1, exec: 0, grenzen: { anfragen: 2000, schreiben: 500, kostenlos: 100000 } }, aktionen: {}, auftraege: { offen: 0 } };
        AGENT.items = [];
        AGENT.recent = [];
        AGENT.at = now;
        agentPaint("", false);
        document.querySelectorAll("#sheet details").forEach((x) => (x.open = true));
      });
      await expect(page.locator("#persUebersicht")).toBeVisible();
      await expect(page.locator("#kz10")).toBeVisible();
      await chk("Agent/Überblick, Entlastung, 10 Kennzahlen", "#sheet");
      await page.locator("#kz10").scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("kennzahlen-2460.png"), fullPage: false });
      expect(found).toEqual({});
      expect(g.errors).toEqual([]);
    });

    test("Gedächtnis-Vorschlag (ab 2.22): Vorschau mit langem Inhalt, Bearbeiten-Fenster, Hinweis bei fehlendem Inhalt", async ({ page }) => {
      const lang = "Bis Ende März 40 zahlende Teilnehmer pro Meetup in Berlin gewinnen, Veranstaltungsraumvermietungsgesellschaft und Kooperationspartnerschaftsvereinbarung eingeschlossen";
      const { errors } = await setupVoice(page, { freigaben: { aufgaben: true, kennzahlen: true, gedaechtnis: true }, chat: () => (input) => (input.tools ? { response: "Soll ich das festhalten?", tool_calls: [{ name: "merken_vorschlagen", arguments: { titel: "Aktuelles operatives Unternehmensziel mit sehr langem Titel zur Prüfung", inhalt: /ohne/.test(input.messages.at(-1).content) ? "" : lang, art: "ziel" } }] } : { response: "ok" }) });
      const found = {};
      const check = async (name, scope = "#app") => {
        await page.waitForTimeout(150);
        const i = await issues(page, scope);
        if (i.length) found[name] = i;
      };
      await page.click('button[data-a="chatNew"]');
      for (const q of ["Merke dir unser Ziel: " + lang, "Merke dir das ohne Inhalt."]) {
        const n = await msgCount(page);
        await page.fill("#chatIn", q);
        await page.click('button[data-a="chatSend"]');
        await expect.poll(() => msgCount(page)).toBe(n + 2);
      }
      await expect(page.locator(".memprev")).toHaveCount(2);
      await check("Chat/Gedächtnis-Vorschlag");
      await page.locator('button[data-a="chatActEdit"]').last().click();
      await expect(page.locator("#ce-x")).toBeVisible();
      await check("Chat/Gedächtnis bearbeiten", "#sheet");
      expect(found).toEqual({});
      expect(errors).toEqual([]);
    });
  });
}

test("Gegenprobe: die Prüfung erkennt echte Darstellungsfehler", async ({ page }) => {
  await seed(page, { state: rich() });
  await page.evaluate(() => {
    const a = document.querySelector("#app");
    a.insertAdjacentHTML("beforeend", '<div style="width:2000px">zu breit</div><div style="overflow:hidden;white-space:nowrap;width:80px">ein langer abgeschnittener Text ohne Punkte</div><button style="height:18px;padding:0;min-height:0">x</button>');
  });
  const i = (await issues(page, "#app")).join(" | ");
  expect(i).toContain("Seite breiter als der Bildschirm");
  expect(i).toContain("ragt aus dem Bildschirm");
  expect(i).toContain("Inhalt abgeschnitten");
  expect(i).toContain("Tippfläche zu klein");
  // ab 2.46: umgebrochene Zahl und überlappende Felder werden erkannt
  await page.evaluate(() => {
    document.querySelector("#app").insertAdjacentHTML("beforeend", '<div class="kv" id="gp" style="width:60px"><span>x</span><b style="overflow-wrap:anywhere;min-width:0">1234567890</b></div><div style="position:relative;height:60px"><input id="gpa" style="position:absolute;left:0;top:0;width:150px"><input id="gpb" style="position:absolute;left:40px;top:10px;width:150px"></div>');
  });
  const z = (await zahlenUndFelder(page, "#app")).join(" | ");
  expect(z).toContain("Zahl umgebrochen");
  expect(z).toContain("Felder überlappen: gpa / gpb");
});
