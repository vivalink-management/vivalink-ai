// Leistungsmessung der Oberfläche (ab 2.36.0): vergleicht zwei Stände der App unter gleichen Bedingungen mit großen,
// künstlichen Datenmengen. Misst nur die Oberfläche (Rechnen + Zeichnen bis zum nächsten Bild), getrennt davon den
// Agenten-Abruf mit simulierter Netzwerkverzögerung. Keine echten Daten, kein Netzwerk nach außen, keine Kosten.
//   node scripts/leistung.mjs <Ordner alt> <Ordner neu> [chromium,webkit]
// Ausgabe: Medianwerte in Millisekunden je Browser, Stand und Messpunkt (Zeilen „LEISTUNG …“ und eine Tabelle).
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { chromium, webkit, devices } from "playwright";

const [altDir, neuDir, browserListe = "chromium"] = process.argv.slice(2);
if (!altDir || !neuDir) {
  console.error("Aufruf: node scripts/leistung.mjs <Ordner alt> <Ordner neu> [chromium,webkit]");
  process.exit(2);
}
const RUNDEN = 5;
const NETZ_MS = 250; // simulierte Antwortzeit des Agenten je Anfrage

function server(dir, port) {
  const p = spawn(process.execPath, ["tests/server.mjs"], { env: { ...process.env, ROOT: resolve(dir), PORT: String(port) }, stdio: "ignore" });
  return new Promise((ok) => setTimeout(() => ok(p), 900));
}
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return Math.round(s[Math.floor(s.length / 2)] * 10) / 10;
};

/* Große, künstliche Datenmenge (alles erkennbar erfunden) */
const DATEN = () => {
  const now = Date.now(),
    day = (n) => new Date(now + n * 864e5).toLocaleDateString("sv-SE");
  const tasks = [],
    memory = [],
    chats = [],
    chatMsgs = [],
    fin = [];
  for (let i = 0; i < 400; i++) tasks.push({ id: "pt" + i, title: "Künstliche Aufgabe " + i, prio: ["hoch", "mittel", "niedrig"][i % 3], area: "Ziele", due: i % 4 ? day((i % 30) - 10) : "", done: i % 2 === 0, doneAt: i % 2 === 0 ? now - (i % 20) * 864e5 : undefined, updatedAt: now - i * 1000 });
  for (let i = 0; i < 500; i++) memory.push({ id: "pm" + i, cat: "Ziele", title: "Künstlicher Eintrag " + i, text: "Erfundener Inhalt für die Leistungsmessung " + i, status: "confirmed", date: day(-i % 200), reason: "", result: "", private: false, active: true, createdAt: now - i * 5000, updatedAt: now - i * 5000 });
  for (let c = 0; c < 40; c++) {
    chats.push({ id: "pc" + c, title: "Künstlicher Chat " + c + " mit einem etwas längeren Titel zur Messung", createdAt: now - c * 3600e3, updatedAt: now - c * 3600e3 });
    const n = c === 0 ? 1500 : 40;
    for (let k = 0; k < n; k++) chatMsgs.push({ id: "pq" + c + "-" + k, chat: "pc" + c, role: k % 2 ? "assistant" : "user", text: "Erfundene Nachricht " + k + " – " + "Inhalt ".repeat(20), at: now - c * 3600e3 - (n - k) * 1000, via: "text", updatedAt: now - c * 3600e3 - (n - k) * 1000 });
  }
  for (let i = 0; i < 200; i++) fin.push({ id: "pf" + i, art: i % 3 ? "ausgabe" : "einnahme", betrag: 10 + i, datum: day(-i), kat: "Sonstige Ausgaben", text: "Künstlicher Posten " + i, updatedAt: now - i });
  return { tasks, memory, chats, chatMsgs, fin };
};

async function messe(browserType, url) {
  const b = await browserType.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
  // Agent als Attrappe mit Verzögerung (Netzwerk getrennt von der Oberfläche messen)
  // gleiche Herkunft wie die App: die Content-Security-Policy erlaubt nur 'self' und die echten Worker-Adressen
  await ctx.addInitScript(() => (window.VL_AGENT_URL = location.origin + "/__mess-agent"));
  const items = Array.from({ length: 30 }, (_, i) => ({ id: "ai" + i, titel: "Künstlicher Vorgang " + i, detail: "Erfundene Beschreibung\n".repeat(8), area: "system", sev: (i % 3) + 1, status: "offen", created: Date.now() - i * 6e4, hash: "h" + i }));
  const status = { einstellungen: { notaus: false, levels: { system: 1 } }, abgeschaltet: false, letzterLauf: Date.now() - 6e4, gesundheit: { ok: true, at: Date.now(), checks: [] }, bereiche: { system: { name: "System", max: 2 } }, stufen: ["Aus", "Beobachten", "Vorbereiten", "Ausführen", "Selbstständig"], stufenGrenze: 2, kontingent: { req: 120, writes: 30, runs: 96, exec: 0, grenzen: { anfragen: 5000, kostenlos: 100000 } }, aktionen: {} };
  await ctx.route("**/__mess-agent/**", async (r) => {
    await new Promise((ok) => setTimeout(ok, NETZ_MS));
    const p = new URL(r.request().url()).pathname;
    const body = p.endsWith("/status") ? status : p.endsWith("/eingang") ? { items, recent: [] } : p.endsWith("/protokoll") ? { eintraege: [] } : {};
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForFunction(() => typeof S !== "undefined" && document.querySelector("#app h1"));
  await page.evaluate(async (d) => {
    Object.assign(S, d);
    migrate();
    await save();
    // Agent-Zugang ohne echte Kopplung (nur Messung)
    window.syncCfg = async () => ({ vid: "v-mess", token: "t-mess" });
  }, DATEN());
  const R = {};
  const add = (k, v) => (R[k] = R[k] || []).push(v);
  for (let runde = 0; runde < RUNDEN; runde++) {
    // App-Start bis zur ersten Darstellung der Startseite (inkl. Laden der Daten aus dem Gerätespeicher)
    await page.reload();
    await page.waitForFunction(() => typeof S !== "undefined" && document.querySelector("#app h1") && S.tasks.length > 100);
    add("start", await page.evaluate(() => performance.now()));
    await page.evaluate(() => (window.syncCfg = async () => ({ vid: "v-mess", token: "t-mess" })));
    const t = await page.evaluate(async () => {
      const frame = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const klick = async (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const t0 = performance.now();
        el.click();
        await frame();
        return performance.now() - t0;
      };
      const o = {};
      for (const tb of ["tasks", "memory", "ai", "more", "studio", "home"]) o["tab_" + tb] = await klick(`#nav button[data-id="${tb}"]`);
      await klick('#nav button[data-id="ai"]');
      o.chat_oeffnen = await klick('[data-a="chatOpen"][data-id="pc0"]');
      await klick('[data-a="chatBack"]');
      await klick('#nav button[data-id="more"]');
      o.mehr_gruppe = await klick("#mg-daten > summary");
      o.thema_dunkel = await klick('[data-a="theme"][data-id="dunkel"]');
      o.thema_hell = await klick('[data-a="theme"][data-id="hell"]');
      o.finanzen_oeffnen = await klick('[data-a="fin"]');
      await klick('[data-a="close"]');
      // Agent: Zeit bis der Status sichtbar ist (enthält Netzwerk), danach zweites Öffnen
      const agent = async () => {
        const t0 = performance.now();
        document.querySelector('[data-a="agent"]').click();
        let ok = false;
        for (let i = 0; i < 1000 && !ok; i++) {
          await new Promise((r) => setTimeout(r, 5));
          ok = !!document.querySelector("#agState");
        }
        if (!ok) throw new Error("Agent-Ansicht nicht erschienen: " + (document.querySelector("#sheet") || {}).textContent);
        const d = performance.now() - t0;
        await new Promise((ok) => setTimeout(ok, 1200));
        document.querySelector('[data-a="close"]').click();
        return d;
      };
      o.agent_erstes = await agent();
      o.agent_zweites = await agent();
      await klick('#nav button[data-id="home"]');
      o.scroll_start = await (async () => {
        const t0 = performance.now();
        for (let y = 0; y < 6000; y += 600) {
          window.scrollTo(0, y);
          await new Promise((ok) => requestAnimationFrame(ok));
        }
        window.scrollTo(0, 0);
        return performance.now() - t0;
      })();
      o.dom_start = document.querySelectorAll("#app *").length;
      return o;
    });
    for (const [k, v] of Object.entries(t)) if (v != null) add(k, v);
  }
  await b.close();
  return Object.fromEntries(Object.entries(R).map(([k, v]) => [k, median(v)]));
}

const BT = { chromium, webkit };
const out = {};
const s1 = await server(altDir, 4311),
  s2 = await server(neuDir, 4312);
try {
  for (const name of browserListe.split(",")) {
    out[name] = { alt: await messe(BT[name], "http://127.0.0.1:4311/"), neu: await messe(BT[name], "http://127.0.0.1:4312/") };
    console.log("LEISTUNG " + name + " " + JSON.stringify(out[name]));
  }
} finally {
  s1.kill();
  s2.kill();
}
for (const [name, r] of Object.entries(out)) {
  console.log(`\n${name} (Median aus ${RUNDEN} Runden, ms; Agent mit ${NETZ_MS} ms simulierter Antwortzeit je Anfrage)`);
  for (const k of Object.keys(r.alt)) console.log(`  ${k.padEnd(18)} alt ${String(r.alt[k]).padStart(8)}   neu ${String(r.neu[k] ?? "–").padStart(8)}`);
}
