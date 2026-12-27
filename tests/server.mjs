// Minimaler statischer Server nur für die automatischen Tests (liefert die App-Dateien aus dem Projektordner).
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { handleVault } from "../server/vault-core.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";
import { handleKpi, memoryRepo, buildKpisV2, V2_KEYS, V2_HISTORY_KEYS } from "../server/kpi-core.mjs";
import { handleAgent, runCron } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { auftragStore, readOnlyPostfach } from "../server/agent-auftrag-store.mjs";
// Nur für Tests: Gegenstelle der Verwaltung (gleiche Logik wie die spätere Edge Function) mit künstlichen Kennzahlen
const kpiRepo = memoryRepo([
  { key: "reg_total", date: "2026-03-09", value: 321 },
  { key: "reg_week", date: "2026-03-09", value: 12 },
  { key: "active_users", date: "2026-03-09", value: 88 },
  { key: "invite_rate", date: "2026-03-09", value: 41.456 },
  { key: "email", date: "2026-03-09", value: 1 },
  { key: "signups", date: "kaputt", value: 3 },
]);
kpiRepo.addCode("135790", Date.now() - 1000);

const repo = resolve(new URL("..", import.meta.url).pathname);
const root = process.env.ROOT ? resolve(repo, process.env.ROOT) : repo; // ROOT=dist-test für die Testversion
const port = Number(process.env.PORT || 4173);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2" };
const allowed = /^\/(index\.html|sw\.js|manifest\.webmanifest|icon-(maskable-)?\d+\.png|favicon\.png|js\/[a-z-]+\.js|brand\/[a-z0-9-]+\.(png|woff2))?$/;

// Nur für Tests: Tresor-Server (gleiche Logik wie der spätere Cloudflare Worker) und eine simulierte Verwaltung.
// Gleicher Speicher-Adapter wie im Cloudflare Worker (D1), hier über SQLite im Arbeitsspeicher
const d1 = sqliteD1(process.env.VAULT_DB || ":memory:"); // VAULT_DB=Datei: Tresor übersteht einen Neustart (Update-Tests)
const vstore = d1Store(d1);
// Datenstücke als Bytes sammeln und erst am Ende dekodieren: sonst wird ein Mehrbyte-Zeichen (z. B. „“), das auf eine
// Stückgrenze fällt, verstümmelt (gelegentlicher Testfehler „storage.save��“ in phase3.spec.mjs)
const readBody = (req) => new Promise((ok) => { const b = []; req.on("data", (c) => b.push(c)); req.on("end", () => ok(Buffer.concat(b).toString("utf8"))); });
const KPI_TOKEN = "ab".repeat(32); // Format wie die echte Gegenstelle (64 Hex-Zeichen)
const kpiBody = (variant) => {
  const base = { format: "vivalink-kpis", version: 1, generatedAt: "2026-03-10T06:00:00Z", meta: { excludesTestAccounts: true, excludesDemoMeetups: true }, values: [{ key: "reg_total", date: "2026-03-09", value: 321, source: "supabase" }, { key: "active_users", date: "2026-03-09", value: 88 }, { key: "invite_rate", date: "2026-03-09", value: 41.5 }, { key: "zukunft", date: "2026-03-09", value: 1 }] };
  if (variant === "pii") base.values.push({ key: "signups", date: "2026-03-09", value: 3, email: "person@example.invalid" });
  if (variant === "extra") base.users = [{ id: 1 }];
  // „meetup-<Tage>-<Plätze>“: nächstes Meetup aus der Verwaltung
  const mu = /^meetup-(\d+)-(\d+)$/.exec(variant || "");
  if (mu) base.values.push({ key: "meetup_days", date: "2026-03-09", value: Number(mu[1]), source: "verwaltung" }, { key: "meetup_capacity", date: "2026-03-09", value: Number(mu[2]), source: "verwaltung" });
  return base;
};

// Nur für Tests: Gegenstelle im Format v2 (gleiche Logik buildKpisV2 wie die Edge Function) mit künstlichen Werten.
// Varianten: ok | start (Startzustand: alles 0, Quoten nicht verfügbar) | incomplete | pruef | abw (unerklärte Abweichung)
//            | fehler (Invariante verletzt) | abwgeld (Live-Geld eines Testkontos, ab 2.59) | legacyX (abweichende Altwerte) | 503once (erster Abruf 503) | bad (legacy ohne Sperre)
const v2Seen = new Set();
const kpiBodyV2 = (variant, now = Date.now()) => {
  const start = variant === "start";
  const cur = Object.fromEntries(V2_KEYS.map((k, i) => [k, start ? 0 : 10 + i]));
  cur.steuerlicher_nettoumsatz_30_tage_eur = null;
  cur.registrierungen_gesamt = start ? 0 : 42;
  // Betriebskennzahlen: nächstes Meetup in 4 Tagen mit 5 Plätzen; im Startzustand kein Meetup, keine Rückmeldungen, keine Kunden
  Object.assign(cur, start
    ? { anmeldungen_naechstes_meetup: null, plaetze_naechstes_meetup: null, tage_bis_naechstes_meetup: null, auslastung_naechstes_meetup_pct: null, warteliste_naechstes_meetup: null,
        absagen_letztes_meetup: null, auslastung_meetups_30_tage_pct: null, feedback_bewertung_30_tage: null, feedback_wieder_dabei_pct: null, wiederkaufrate_pct: null }
    : { tage_bis_naechstes_meetup: 4, plaetze_naechstes_meetup: 5, anmeldungen_naechstes_meetup: 3, auslastung_naechstes_meetup_pct: 60, feedback_bewertung_30_tage: 4.5 });
  cur.annahmequote_30_tage = start ? null : 37.5;
  if (start) for (const k of ["antwortquote_30_tage", "annahmequote_beantwortet_30_tage", "registrierung_zu_kunde_pct"]) cur[k] = null;
  const day = (d) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date(now - d * 864e5));
  const history = start ? [] : [1, 2, 3].map((d) => ({ date: day(d), ...Object.fromEntries(V2_HISTORY_KEYS.map((k) => [k, (cur[k] ?? 0) - d])) }));
  const inv = ["live_zahlungen_hoechstens_alte_zahlungen", "kernfunktion_gleich_verlauf_heute", "klassen_summe_gleich_profile", "live_plus_test_gleich_alle_bezahlten", "keine_registrierung_vor_zaehlbeginn", "steuersatz_nicht_geschaetzt"]
    .map((k, i) => ({ art: "invariante", kennzahl: k, alt: null, neu: null, differenz: null, ursache: null, ergebnis: variant === "fehler" && i === 2 ? "fehler" : "ok" }));
  const cmp = [{ art: "vergleich", kennzahl: "registrierungen_gesamt", alt: 46, neu: cur.registrierungen_gesamt, differenz: cur.registrierungen_gesamt - 46, ursache: variant === "abw" ? "unerklaert" : "zaehlbeginn,testkonto_automatisch", ergebnis: "info" }, { art: "vergleich", kennzahl: "zahlungen_30_tage_eur", alt: 12.34, neu: variant === "abwgeld" ? 39.95 : 0, differenz: variant === "abwgeld" ? 27.61 : -12.34, ursache: variant === "abwgeld" ? "testmodus,unerklaert" : "testmodus", ergebnis: "info" }, ...inv];
  const parts = {
    current: variant === "incomplete" ? null : cur,
    history,
    testData: { accounts: 3, bookings: 2, invitations: 1, payments: 12.34, refunds: 5.67 },
    quality: { konten_echt: start ? 0 : 40, konten_pruefen: variant === "pruef" ? 3 : 0, konten_test: 5, zahlungen_ohne_modus: 0, einladungen_zusammengefuehrt: 0 },
    comparison: cmp,
  };
  const lx = variant === "legacyX";
  const legacy = [{ key: "reg_total", date: day(0), value: lx ? 99999 : 46 }, { key: "payments", date: day(0), value: lx ? 123456 : 12.34 }, { key: "invite_rate", date: day(0), value: lx ? 100 : 20 }, { key: "meetup_days", date: day(0), value: 4 }, { key: "meetup_capacity", date: day(0), value: 15 }];
  const out = buildKpisV2(parts, legacy, now, { excludesTestAccounts: true, excludesDemoMeetups: true });
  if (variant === "bad") out.legacy[0].strategic_use = true;
  return out;
};

/* Nur für Tests: Hintergrund-Agent (gleiche Logik wie der Worker „vivalink-agent“) unter /agent, eigener Speicher,
   Gerätezugang aus dem Tresor dieses Test-Servers (nur lesend); Gesundheitscheck gegen diesen Test-Server.
   Anbindung „intern“ ist eine Attrappe (zählt nur); Senden/Veröffentlichen gibt es nicht (Richtlinie). /__agent-cron löst einen zeitgesteuerten Lauf aus. */
const agentSent = [];
const agentDb = sqliteD1();
const agentDeps = {
  store: agentStore(agentDb),
  vaultStore: readOnlyVault(d1),
  auftraege: auftragStore(agentDb), // ab 1.6.0 wie im Worker: gemeinsame Auftragswarteschlange im Agenten-Speicher
  postfach: readOnlyPostfach(d1), // nur lesend: Postfach „in“ (Einmal-Kennung des Claude-Kanals)
  env: { APP_URL: `http://127.0.0.1:${port}/`, SYNC_URL: `http://127.0.0.1:${port}/agent-test-sync`, ALLOWED_ORIGIN: `http://127.0.0.1:${port}` },
  connectors: { intern: { run: async (type, args) => (agentSent.push({ type, args }), { ok: true, text: "ausgeführt (Testattrappe)" }) } },
  /* Erreichbarkeitsprüfung: künstliche Adressen (*.example.invalid) antworten aus agentWeb, alles andere wie gewohnt */
  fetch: (url, init) => {
    const h = new URL(String(url)).hostname;
    if (String(url) === "https://oauth2.googleapis.com/revoke" && agentDeps.env.GOOGLE_CLIENT_ID) return Promise.resolve(new Response("", { status: 200 }));
    if (h === "oauth2.googleapis.com" && agentDeps.env.GOOGLE_CLIENT_ID) {
      // Google-Attrappe (nur Testumgebung): Code „gut“ → genau „Kopfzeilen lesen“ mit Erneuerungsschlüssel
      const p = new URLSearchParams(init.body);
      if (p.get("grant_type") === "refresh_token" && agentGoogle.widerruf === "entzogen") return Promise.resolve(new Response('{"error":"invalid_grant","error_description":"Token has been expired or revoked."}', { status: 400 }));
      if (p.get("grant_type") === "refresh_token" && agentGoogle.widerruf === "stoerung") return Promise.resolve(new Response("{}", { status: 503 }));
      const ok = p.get("code") === "gut" || p.get("refresh_token") === "rt-test";
      return Promise.resolve(ok ? Response.json({ access_token: "at-test", refresh_token: "rt-test", scope: "https://www.googleapis.com/auth/gmail.metadata" }) : new Response("{}", { status: 400 }));
    }
    if (h === "gmail.googleapis.com" && agentDeps.env.GOOGLE_CLIENT_ID) return Promise.resolve(Response.json({ messages: [] }));
    if (!h.endsWith(".example.invalid")) return fetch(url, init);
    const z = agentWeb[h];
    if (z === undefined || z === "aus") return Promise.reject(new Error("nicht erreichbar (Testattrappe)"));
    // Zustand: Statuscode oder { status, server } (öffentliche Kopfzeile „server“ zur Anbieter-Erkennung)
    const o = typeof z === "object" ? z : { status: z };
    return Promise.resolve(new Response("<html>" + h + "</html>", { status: o.status || 200, headers: o.server ? { server: o.server } : {} }));
  },
};
const agentWeb = {};
const agentGoogle = { widerruf: "" };
const srv = http
  .createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    // Update-Tests (abgeschottet): Synchronisierungsadresse auf demselben Ursprung, antwortet wie ein ausgefallener Server
    if (path.startsWith("/__sync-ausfall/")) return res.writeHead(503, { "content-type": "application/json", "cache-control": "no-store" }).end('{"error":"vorübergehend nicht erreichbar"}');
    if (path === "/agent-test-sync/v1/health") return res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true,"service":"vivalink-sync"}');
    if (path.startsWith("/agent/v1/agent/")) {
      const r = await handleAgent({ method: req.method, path: path.slice(6), auth: req.headers.authorization, body: req.method === "POST" ? await readBody(req) : null, client: req.headers["x-test-client"] || "", query: new URL(req.url, "http://x").search }, agentDeps);
      return res.writeHead(r.status, r.headers).end(r.body);
    }
    if (path === "/__agent-cron") {
      const q = new URL(req.url, "http://x").searchParams;
      const r = await runCron(agentDeps, { now: Number(q.get("now")) || Date.now() });
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(r));
    }
    if (path === "/__agent-item" && req.method === "POST") {
      // künstlicher Vorgang (z. B. aus einer externen Quelle) – nur Testumgebung
      const { createItem } = await import("../server/agent-core.mjs");
      const b = JSON.parse(await readBody(req));
      const c = { store: agentDeps.store, created: 0, steps: 0, now: Date.now(), env: {}, protokoll: (e) => agentDeps.store.log(e) };
      const r = await createItem(c, b);
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(r));
    }
    if (path === "/__agent-auftrag") {
      // nur Testumgebung: App-Auftrag direkt in die Warteschlange legen (POST) bzw. lesen (GET ?id=)
      const q = new URL(req.url, "http://x").searchParams;
      if (req.method === "GET") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(await agentDeps.auftraege.get(q.get("id"))));
      const o = JSON.parse((await readBody(req)) || "{}");
      const now = Date.now();
      const a = { id: o.id, schluessel: "test:" + o.id, typ: "appstore_start", status: "wartet_ausfuehrung", ausfuehrer: "app", prio: 200, created: now, updated: now, titel: o.titel || "Testauftrag", ziel: "app_start", dringlichkeit: "mittel", kontext: o.kontext || {}, app: { art: o.art, kontext: o.kontext || {} }, plan: [], nachweis: [], versuche: 0, maxVersuche: 3, faellig: now, verlauf: [], quelle: "test" };
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: await agentDeps.auftraege.add(a) }));
    }
    if (path === "/__agent-owner") {
      // nur Testumgebung: Eigentümer setzen wie später per Worker-Secret (Prüfsumme „agent:<Tresor-Kennung>“)
      const q = new URL(req.url, "http://x").searchParams;
      agentDeps.env.AGENT_OWNER = q.has("add") ? [agentDeps.env.AGENT_OWNER, q.get("add")].filter(Boolean).join(",") : q.get("h") || "";
      return res.writeHead(200).end("ok");
    }
    if (path === "/__agent-web") {
      // nur Testumgebung: Adressen wie später per Worker-Variable UEBERWACHUNG, Zustand je Host (Statuscode oder „aus“)
      const q = new URL(req.url, "http://x").searchParams;
      agentDeps.env.UEBERWACHUNG = q.get("ziele") || "";
      for (const k of Object.keys(agentWeb)) delete agentWeb[k];
      Object.assign(agentWeb, JSON.parse(q.get("zustand") || "{}"));
      return res.writeHead(200).end("ok");
    }
    if (path === "/__agent-google-widerruf") {
      // nur Testumgebung: Zugang bei Google entzogen („entzogen“), vorübergehende Störung („stoerung“) oder wieder normal („“)
      agentGoogle.widerruf = new URL(req.url, "http://x").searchParams.get("art") || "";
      return res.writeHead(200).end("ok");
    }
    if (path === "/__agent-google") {
      // nur Testumgebung: E-Mail-Baustein einrichten wie später per Worker-Secrets (künstliche Werte)
      Object.assign(agentDeps.env, { GOOGLE_CLIENT_ID: "123456789012-abcdefghijklmnop0123456789abcdef.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "secret-test", GOOGLE_KEY: "t".repeat(40), GOOGLE_REDIRECT: "https://agent.example.invalid/v1/agent/google/rueckruf" });
      return res.writeHead(200).end("ok");
    }
    if (path === "/__agent-cap") {
      agentDeps.env.AGENT_MAX_STUFE = new URL(req.url, "http://x").searchParams.get("n") || "";
      return res.writeHead(200).end("ok");
    }
    if (path === "/__agent-sent") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(agentSent));
    // Nur für Tests: Weiterleitung an den echten Worker (wrangler dev), damit die App ihn unter ihrer eigenen Adresse erreicht
    if (process.env.WORKER_URL && path.startsWith("/worker/")) {
      const body = ["PUT", "POST", "DELETE"].includes(req.method) ? await readBody(req) : undefined;
      const h = {};
      for (const k of ["authorization", "content-type", "x-vl-task-token", "origin"]) if (req.headers[k]) h[k] = req.headers[k];
      if (process.env.WORKER_ORIGIN && h.origin) h.origin = process.env.WORKER_ORIGIN; // echter Server: nur die App-Adresse ist erlaubt
      const r = await fetch(process.env.WORKER_URL + path.slice(7), { method: req.method, headers: h, body });
      res.writeHead(r.status, { "content-type": r.headers.get("content-type") || "application/json" }).end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    // Nur für Tests: Weiterleitung an die lokale Edge Function der Verwaltungs-Testumgebung (tests/verwaltung/env.mjs),
    // /kpi-edge/<port>/… → http://127.0.0.1:<port>/functions/v1/management-kpis/… (nur Ports 8700–8799)
    const ke = path.match(/^\/kpi-edge\/(87\d\d)(\/.*)$/);
    if (ke) {
      const h = {};
      for (const k of ["authorization", "content-type", "origin", "accept"]) if (req.headers[k]) h[k] = req.headers[k];
      const body = req.method === "POST" ? await readBody(req) : undefined;
      try {
        const r = await fetch(`http://127.0.0.1:${ke[1]}/functions/v1/management-kpis${ke[2]}${new URL(req.url, "http://x").search}`, { method: req.method, headers: h, body });
        res.writeHead(r.status, { "content-type": r.headers.get("content-type") || "application/json" }).end(Buffer.from(await r.arrayBuffer()));
      } catch {
        res.writeHead(502).end("");
      }
      return;
    }
    if (path.startsWith("/v1/")) {
      // x-test-client: nur im Testserver, um die Begrenzung von Fehlversuchen je Absender zu prüfen
      const client = req.headers["x-test-client"] || ""; // ohne Kennung keine Begrenzung (Tests laufen alle von derselben Adresse)
      // wie server/sync-worker.js: unerwartete Fehler (z. B. D1-Grenze) als lesbare Antwort
      let r;
      try {
        r = await handleVault({ method: req.method, path, auth: req.headers.authorization, taskToken: req.headers["x-vl-task-token"], body: ["PUT", "POST", "DELETE"].includes(req.method) ? await readBody(req) : null, client }, vstore);
      } catch (e) {
        const big = /too big|too large|SQLITE_TOOBIG|length/i.test(String((e && e.message) || ""));
        r = { status: big ? 413 : 500, headers: { "content-type": "application/json" }, body: JSON.stringify({ error: big ? "too large" : "server" }) };
      }
      res.writeHead(r.status, r.headers).end(r.body);
      return;
    }
    if (path === "/__vault-dump") {
      await vstore.get("init");
      const rows = d1.raw.prepare("SELECT k, v FROM kv").all();
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(rows.filter((r) => r.k.startsWith("v:")).map((r) => JSON.parse(r.v))));
    }
    if (path === "/__store-dump") {
      await vstore.get("init");
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(d1.raw.prepare("SELECT k, v FROM kv").all()));
    }
    if (path.startsWith("/kpi-core/")) {
      // nur Testserver: frischer Einmalcode je Test, Widerruf nur für das eigene Gerät
      if (path === "/kpi-core/__code") {
        const code = String(100000 + Math.floor(Math.random() * 899999));
        await kpiRepo.addCode(code, Date.now() + 600e3);
        return res.writeHead(200, { "content-type": "text/plain" }).end(code);
      }
      if (path === "/kpi-core/__revoke") return await kpiRepo.revokeToken(new URL(req.url, "http://x").searchParams.get("t") || ""), res.writeHead(200).end("ok");
      const r = await handleKpi({ method: req.method, path, auth: req.headers.authorization, body: req.method === "POST" ? await readBody(req) : null }, kpiRepo);
      return res.writeHead(r.status, r.headers).end(r.body);
    }
    if (path.startsWith("/kpi2/")) {
      if (path.endsWith("/pair") && req.method === "POST") {
        const b = JSON.parse((await readBody(req)) || "{}");
        return b.code === "123456" ? res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ token: KPI_TOKEN })) : res.writeHead(401).end();
      }
      if (path.endsWith("/kpis")) {
        if (req.headers.authorization !== "Bearer " + KPI_TOKEN) return res.writeHead(401).end();
        const variant = path.split("/")[2];
        if (variant.startsWith("503once") && !v2Seen.has(variant)) return v2Seen.add(variant), res.writeHead(503, { "content-type": "application/json" }).end('{"error":"unavailable"}');
        // wie die echte Gegenstelle: v2 nur auf Anforderung, sonst v1
        if (new URL(req.url, "http://x").searchParams.get("format") !== "2" && !String(req.headers.accept || "").includes("application/vnd.vivalink-kpis.v2+json")) return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(kpiBody("ok")));
        return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(kpiBodyV2(variant.replace(/^503once-?/, "") || "ok")));
      }
    }
    if (path.startsWith("/kpi/")) {
      if (path.endsWith("/pair") && req.method === "POST") {
        const b = JSON.parse((await readBody(req)) || "{}");
        return b.code === "123456" ? res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ token: KPI_TOKEN })) : res.writeHead(401).end();
      }
      if (path.startsWith("/kpi/") && path.endsWith("/kpis")) {
        if (req.headers.authorization !== "Bearer " + KPI_TOKEN) return res.writeHead(401).end();
        return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(kpiBody(path.split("/")[2])));
      }
    }
    if (!allowed.test(path)) {
      res.writeHead(404).end("not found");
      return;
    }
    const file = normalize(join(root, path === "/" ? "index.html" : path));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    try {
      // Testvorlagen (z. B. Version 1) liegen als .txt im Repository, damit GitHub Pages sie nicht als App ausliefert.
      const body = await readFile(file).catch(() => readFile(file + ".txt"));
      res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      res.end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  })
  .listen(port, "127.0.0.1", () => console.log("Testserver auf http://127.0.0.1:" + port));
/* Ruhende Verbindungen nicht nach 5 s (Node-Standard) schließen: Playwright (route.fetch) verwendet Verbindungen wieder;
   schloss der Server sie im selben Moment, endete die Anfrage mit „socket hang up“ (unzuverlässiger WebKit-Test in
   agent-app.spec.mjs, 15.12.2026). Länger als die Wiederverwendungszeit des Clients halten. */
srv.keepAliveTimeout = 65_000;
srv.headersTimeout = 66_000;
