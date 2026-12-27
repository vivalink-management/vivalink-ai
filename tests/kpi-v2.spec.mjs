// Geprüfte Geschäftskennzahlen (Format v2, Übergabe vom 30.11.2026): Gegenstelle (8.3) und App (Stufe C).
// Nur künstliche Werte. Grundsatz: Strategische Analysen bekommen ausschließlich v2-values; legacy und v1 fließen nie ein.
import { test, expect } from "@playwright/test";
import { ready, state, kv } from "./helpers.mjs";
import { handleKpi, memoryRepo, buildKpis, buildKpisV2, V2_KEYS, V2_HISTORY_KEYS, MAX_CALLS_PER_HOUR, MAX_PAIR_FAILS, wantsV2 } from "../server/kpi-core.mjs";
import { parseMapping } from "../server/kpi-pg.mjs";
import { grantsSql, edgeSingleFile } from "../scripts/verwaltung.mjs";
import { KPI_KEYS } from "../server/kpi-core.mjs";
import { readFileSync } from "node:fs";

// ---------------- Gegenstelle (server/kpi-core.mjs) ----------------
const NOW = Date.parse("2026-12-03T09:00:00Z");
const day = (d) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date(NOW - d * 864e5));
const LEGACY = [
  { key: "reg_total", date: day(0), value: 46 },
  { key: "payments", date: day(0), value: 12.34 },
  { key: "email", date: day(0), value: 1 }, // unbekannt → verworfen
];
function parts(over = {}) {
  const current = Object.fromEntries(V2_KEYS.map((k, i) => [k, i]));
  current.steuerlicher_nettoumsatz_30_tage_eur = null;
  current.annahmequote_30_tage = null;
  return {
    current,
    history: [1, 2].map((d) => ({ date: day(d), ...Object.fromEntries(V2_HISTORY_KEYS.map((k) => [k, d])) })),
    testData: { accounts: 3, bookings: 2, invitations: 1, payments: 12.34, refunds: 5.67 },
    quality: { konten_echt: 0, konten_pruefen: 0, konten_test: 5, zahlungen_ohne_modus: 0, einladungen_zusammengefuehrt: 0 },
    comparison: [
      { art: "vergleich", kennzahl: "registrierungen_gesamt", alt: 4, neu: 0, differenz: -4, ursache: "zaehlbeginn,testkonto_automatisch", ergebnis: "info" },
      { art: "invariante", kennzahl: "klassen_summe_gleich_profile", alt: 5, neu: 5, differenz: null, ursache: null, ergebnis: "ok" },
      { art: "invariante", kennzahl: "frei erfunden mit max@example.com", alt: 1, neu: 1, differenz: 0, ursache: "Freitext", ergebnis: "ok" }, // wird verworfen
    ],
    ...over,
  };
}
async function paired(repo) {
  await repo.addCode("24681357", NOW + 600e3);
  const r = await handleKpi({ method: "POST", path: "/pair", body: JSON.stringify({ code: "24681357", device: "iPhone" }), now: NOW }, repo);
  return JSON.parse(r.body).token;
}
const get = (repo, token, extra = {}) => handleKpi({ method: "GET", path: "/functions/v1/management-kpis/kpis", auth: "Bearer " + token, now: NOW, ...extra }, repo);

test("Gegenstelle: ohne Format-Anforderung byte-gleich v1 (auch wenn v2 verfügbar ist); v2 nur mit ?format=2 oder Accept", async () => {
  const withV2 = memoryRepo(LEGACY, parts());
  const without = memoryRepo(LEGACY);
  const a = await get(withV2, await paired(withV2));
  const b = await get(without, await paired(without));
  expect(a.status).toBe(200);
  expect(a.body).toBe(b.body); // byte-gleich
  expect(a.body).toBe(JSON.stringify(buildKpis(LEGACY, NOW, { excludesTestAccounts: true, excludesDemoMeetups: true })));
  expect(Object.keys(JSON.parse(a.body))).toEqual(["format", "version", "generatedAt", "meta", "values"]);
  const t = await paired(withV2);
  expect(JSON.parse((await get(withV2, t, { query: "?format=2" })).body).version).toBe(2);
  expect(JSON.parse((await get(withV2, t, { accept: "application/vnd.vivalink-kpis.v2+json" })).body).version).toBe(2);
  expect(JSON.parse((await get(withV2, t, { query: "?format=20" })).body).version).toBe(1);
  expect(JSON.parse((await get(without, await paired(without), { query: "?format=2" })).body).version).toBe(1); // Server ohne v2 → v1
  expect([wantsV2("?a=1&format=2", ""), wantsV2("", "text/html"), wantsV2("?format=2x", "")]).toEqual([true, false, false]);
});

test("Gegenstelle v2: alle Kennzahlen der Freigabeliste, Status statt 0, legacy gesperrt, feste Texte, Abgleich ohne Freitext", async () => {
  const repo = memoryRepo(LEGACY, parts());
  const j = JSON.parse((await get(repo, await paired(repo), { query: "?format=2" })).body);
  expect(Object.keys(j)).toEqual(["format", "version", "generatedAt", "meta", "values", "legacy"]);
  const heute = j.values.filter((v) => v.date === day(0));
  expect(heute.map((v) => v.key).sort()).toEqual([...V2_KEYS].sort());
  expect(heute.find((v) => v.key === "steuerlicher_nettoumsatz_30_tage_eur")).toMatchObject({ value: null, status: "nicht_verfuegbar" });
  expect(heute.find((v) => v.key === "annahmequote_30_tage")).toMatchObject({ value: null, status: "nicht_verfuegbar" });
  expect(heute.find((v) => v.key === "registrierungen_gesamt")).toMatchObject({ value: 0, status: "ok" }); // echte Null bleibt 0
  expect(j.values.filter((v) => v.date < day(0)).length).toBe(2 * V2_HISTORY_KEYS.length);
  expect(j.legacy.map((x) => x.key)).toEqual(["reg_total", "payments"]);
  expect(j.legacy.every((x) => x.strategic_use === false)).toBe(true);
  expect(j.meta).toMatchObject({ realSince: "2026-11-30", vatRate: "nicht_hinterlegt", incomplete: false, testData: { payments: 12.34, refunds: 5.67 } });
  expect(j.meta.comparison.map((r) => r.kennzahl)).toEqual(["registrierungen_gesamt", "klassen_summe_gleich_profile"]);
  const s = JSON.stringify(j);
  expect(s).not.toContain("@");
  expect(s).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  expect(s).not.toContain("Freitext");
});

test("Gegenstelle v2: fehlender Teil (z. B. fehlendes Recht) → meta.incomplete mit Schlüsseln, nie still übersprungen", async () => {
  for (const [over, missing] of [
    [{ current: null }, V2_KEYS],
    [{ quality: null }, ["quality"]],
    [{ comparison: null }, ["comparison"]],
    [{ history: null }, ["verlauf"]],
    [{ testData: null }, ["testData"]],
    [{ current: Object.fromEntries(V2_KEYS.filter((k) => k !== "kunden_gesamt").map((k) => [k, 1])) }, ["kunden_gesamt"]],
  ]) {
    const repo = memoryRepo(LEGACY, parts(over));
    const j = JSON.parse((await get(repo, await paired(repo), { query: "?format=2" })).body);
    expect(j.meta.incomplete, JSON.stringify(missing)).toBe(true);
    expect(j.meta.missing).toEqual(missing);
  }
});

test("Gegenstelle v2: Zugangsschutz wie v1 – 401 ohne/widerrufenem Token, 429 ab dem 61. Abruf, 429 nach 10 Fehlversuchen beim Koppeln", async () => {
  const repo = memoryRepo(LEGACY, parts());
  expect((await handleKpi({ method: "GET", path: "/kpis", query: "?format=2", now: NOW }, repo)).status).toBe(401);
  const t = await paired(repo);
  for (let i = 0; i < MAX_CALLS_PER_HOUR; i++) expect((await get(repo, t, { query: "?format=2" })).status).toBe(200);
  expect((await get(repo, t, { query: "?format=2" })).status).toBe(429);
  await repo.revokeToken(t);
  expect((await get(repo, t, { query: "?format=2" })).status).toBe(401);
  const r2 = memoryRepo(LEGACY, parts());
  for (let i = 0; i < MAX_PAIR_FAILS; i++) await handleKpi({ method: "POST", path: "/pair", body: '{"code":"11111111"}', now: NOW }, r2);
  expect((await handleKpi({ method: "POST", path: "/pair", body: '{"code":"11111111"}', now: NOW }, r2)).status).toBe(429);
});

test("Zuordnung v2: nur Sichten, Rechte genau für die zugeordneten Sichten und Funktionen; Einschleusen unmöglich; öffentliche Datei ohne interne Namen", async () => {
  const m = { _v2: { aktuell: "management_ai.a", verlauf: "management_ai.b", testmodus: "management_ai.c", qualitaet: "management_ai.d", abgleich: "management_ai.e", funktionen: ["management_ai.f(integer, timestamptz)", "management_ai.g()"] } };
  expect(grantsSql(m).trim().split("\n").slice(2)).toEqual([
    'grant usage on schema "management_ai" to management_ai;',
    ...["a", "b", "c", "d", "e"].map((x) => `grant select on "management_ai"."${x}" to management_ai;`),
    'grant execute on function "management_ai"."f"(integer, timestamptz) to management_ai;',
    'grant execute on function "management_ai"."g"() to management_ai;',
  ]);
  for (const bad of [{ aktuell: "x; drop table y" }, { aktuell: "management_ai.f()" }, { funktionen: ["x.y(int); drop"] }, { verlaufDatum: "tag--" }])
    expect(parseMapping({ _v2: bad }, KPI_KEYS).errors.length, JSON.stringify(bad)).toBe(1);
  // öffentliche mapping.json: v2-Quellen leer (echte Namen nur im privaten Repository) → Gegenstelle bleibt bei v1
  const pub = JSON.parse(readFileSync(new URL("../server/supabase/functions/management-kpis/mapping.json", import.meta.url), "utf8"));
  expect(Object.values(parseMapping(pub, KPI_KEYS).v2.sources)).toEqual([]);
  expect(edgeSingleFile(pub)).toContain("buildKpisV2");
});

// ---------------- App (Stufe C) ----------------
async function dev(browser, variant, { clock } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript((u) => (window.VL_KPI_URL = u), "http://127.0.0.1:4173/kpi2/" + variant);
  const p = await ctx.newPage();
  if (clock) await p.clock.setFixedTime(clock);
  await p.goto("/");
  await ready(p);
  expect(await p.evaluate(() => kpiPair("123456"))).toEqual({ ok: true });
  return { ctx, p };
}
const entries = (s, key) => s.metrics.find((m) => m.key === key).entries.filter((e) => !e.deleted);

test("App fordert v2 an: nur geprüfte Werte als Quelle „verwaltung-v2“, nicht verfügbare Werte nie als 0, legacy nicht gespeichert", async ({ browser }) => {
  const { ctx, p } = await dev(browser, "ok");
  const reqs = [];
  p.on("request", (r) => r.url().includes("/kpis") && reqs.push({ url: r.url(), accept: r.headers().accept }));
  const r = await p.evaluate(() => kpiSync());
  expect(r).toMatchObject({ ok: true, format: 2, incomplete: false });
  // v2 per Accept-Header; die Adresse bleibt ohne Parameter
  expect(reqs.length).toBeGreaterThan(0);
  expect(reqs.every((x) => x.url.endsWith("/kpis") && x.accept === "application/vnd.vivalink-kpis.v2+json")).toBe(true);
  const s = await state(p);
  const neu = entries(s, "reg_total").sort((x, y) => x.date.localeCompare(y.date)).at(-1);
  expect([neu.src, neu.real, neu.value]).toEqual(["verwaltung-v2", true, 42]);
  expect(entries(s, "reg_total").length).toBe(4); // heute + 3 Vortage (Verlauf)
  expect(entries(s, "invite_rate").map((e) => e.value)).toEqual([37.5]);
  // legacy-Werte (46, 12,34) erscheinen nirgends als Kennzahl-Eintrag
  expect(s.metrics.flatMap((m) => m.entries).some((e) => e.src === "verwaltung")).toBe(false);
  expect(s.meetup.goal).toBe("5"); // Meetup-Karte (Plätze) jetzt aus den geprüften Betriebskennzahlen (legacy: 15)
  // Betriebskennzahlen mit Karte (Verlauf entsteht aus den täglichen Abrufen): geprüft, Quelle verwaltung-v2
  // (künstliche Werte der Test-Gegenstelle: 10 + Position in der Freigabeliste)
  for (const [k, v] of [["active_users", 10 + V2_KEYS.indexOf("aktive_nutzer_30_tage")], ["signups", 3], ["customers", 10 + V2_KEYS.indexOf("kunden_gesamt")], ["rating", 4.5]])
    expect(entries(s, k).sort((x, y) => x.date.localeCompare(y.date)).map((e) => [e.src, e.value]).at(-1), k).toEqual(["verwaltung-v2", v]);
  expect(entries(s, "customers").length).toBe(4); // Kunden gesamt mit Verlauf (heute + 3 Vortage)
  const cfg = await kv(p, "kpi-config");
  expect(cfg).toMatchObject({ format: 2, v2: { incomplete: false, missing: [] } });
  expect(cfg.v2.current.steuerlicher_nettoumsatz_30_tage_eur).toMatchObject({ value: null, status: "nicht_verfuegbar" });
  // Startzustand: echte Nullen ja, Quoten „nicht verfügbar“ (kein Eintrag, keine 0)
  const st = await dev(browser, "start");
  await st.p.evaluate(() => kpiSync());
  const s2 = await state(st.p);
  expect(entries(s2, "reg_total").map((e) => e.value)).toEqual([0]);
  expect(entries(s2, "invite_rate")).toEqual([]);
  const lage = await st.p.evaluate(() => kpiLageV2().map((b) => b.t).join("\n"));
  expect(lage).toContain("Nicht verfügbar (nicht 0, nicht geschätzt): ");
  expect(lage).toContain("Annahmequote (30 Tage, %) (noch keine Einladungen im Zeitraum)");
  expect(lage).toContain("Steuerlicher Nettoumsatz (30 Tage, €) (kein Umsatzsteuersatz hinterlegt)");
  expect(lage).toContain("KEIN steuerlicher Nettoumsatz");
  // Betriebskennzahlen im Startzustand: kein nächstes Meetup, keine Rückmeldungen → nicht verfügbar mit Grund, nie 0
  expect(lage).toContain("Anmeldungen nächstes Meetup (kein nächstes Meetup veröffentlicht)");
  expect(lage).toContain("Bewertung der Meetups (1–5, 30 Tage) (keine Rückmeldungen in den letzten 30 Tagen)");
  expect(entries(s2, "signups")).toEqual([]);
  expect(entries(s2, "rating")).toEqual([]);
  expect(entries(s2, "active_users").map((e) => e.value)).toEqual([0]); // echte Null
  await ctx.close();
  await st.ctx.close();
});

test("Strategische Analysen nutzen nur v2-values: absichtlich abweichende legacy-Werte ändern keine Empfehlung, keinen Bericht, keine Analyse", async ({ browser }) => {
  const clock = new Date("2026-12-03T10:00:00");
  const capture = async (variant) => {
    const { ctx, p } = await dev(browser, variant, { clock });
    await p.evaluate(() => kpiSync());
    const out = await p.evaluate(() => ({
      ki: kiKennzahlen().map((b) => b.k + ":" + b.t.replace(/zuletzt erfolgreich abgerufen [^;.]*/, "")),
      lokal: TOOLS.kennzahlen.run().map((b) => b.k + ":" + b.t),
      bericht: weeklyReport().text,
      befunde: findings().map((f) => f.id + ":" + f.title),
      studio: studioPrompt(today().slice(0, 7)),
      werte: S.metrics.map((m) => [m.key, (cur(m) || {}).value ?? null]),
    }));
    await ctx.close();
    return out;
  };
  const a = await capture("ok");
  const b = await capture("legacyX"); // legacy: 99.999 Registrierungen, 123.456 € Zahlungen, 100 % Annahme
  expect(b).toEqual(a);
  const all = JSON.stringify(b);
  for (const x of ["99999", "99.999", "123456", "123.456"]) expect(all).not.toContain(x);
  // Filterfunktion: lässt nur v2-values mit Status ok durch
  const { p, ctx } = await dev(browser, "ok");
  const f = await p.evaluate(() => kpiStrategic({ ok: true, values: [{ key: "kunden_gesamt", value: 3, status: "ok" }, { key: "kunden_gesamt", value: null, status: "nicht_verfuegbar" }, { key: "reg_total", value: 9, status: "ok" }, { key: "kunden_30_tage", value: 1, status: "ok", strategic_use: false }] }).map((x) => x.key));
  expect(f).toEqual(["kunden_gesamt"]);
  await ctx.close();
});

test("Alle geprüften Kennzahlen erreichen die Analysen (auch ohne eigene Karte); nicht verfügbare nur als Lücke; keine Altwerte", async ({ browser }) => {
  const { ctx, p } = await dev(browser, "ok");
  await p.evaluate(() => kpiSync());
  const r = await p.evaluate(() => ({ ki: kiKennzahlen().map((b) => b.t).join("\n"), lokal: TOOLS.kennzahlen.run().map((b) => b.t).join("\n") }));
  for (const t of [r.ki, r.lokal]) {
    expect(t).toContain("Weitere geprüfte Geschäftskennzahlen (Verwaltung");
    for (const l of ["Neue Kunden (30 Tage): ", "Wiederkaufrate (%): ", "Nutzer mit aktivierten Einladungen: ", "Meetups durchgeführt (30 Tage): ", "Auslastung nächstes Meetup (%): 60 %"]) expect(t, l).toContain(l);
    expect(t).not.toContain("Steuerlicher Nettoumsatz (30 Tage, €): "); // nicht verfügbar → nur als Lücke genannt
    expect(t).toContain("Steuerlicher Nettoumsatz (30 Tage, €) (kein Umsatzsteuersatz hinterlegt)");
  }
  // Kennzahlen mit Karte erscheinen mit Verlauf/Zeitraum statt doppelt in der Sammelzeile
  expect(r.ki).toMatch(/Aktive Nutzer \(30 Tage\): \d+ .*Zeitraum: in den 30 Tagen bis zum Stand aktiv \(ohne Test-, Review- und Admin-Konten/);
  expect(r.ki).not.toMatch(/Weitere geprüfte[^\n]*Aktive Nutzer \(30 Tage\)/);
  await ctx.close();
});

test("Hinweise: v1-Server → „noch nicht geprüft“; unvollständig → Lücke genannt; Prüffälle; Abweichung im Abgleich → Befund", async ({ browser }) => {
  // Server liefert nur v1 (alte Edge Function): App bleibt bei v1, Werte ungeprüft, Hinweis
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript(() => (window.VL_KPI_URL = "http://127.0.0.1:4173/kpi/ok"));
  const p = await ctx.newPage();
  await p.goto("/");
  await ready(p);
  await p.evaluate(() => kpiPair("123456"));
  expect(await p.evaluate(() => kpiSync())).toMatchObject({ ok: true });
  expect(await p.evaluate(() => [KPI_STATE.format, (findings().find((f) => f.id === "sys-kpi") || {}).title, cur(S.metrics.find((m) => m.key === "reg_total"))])).toEqual([1, "Geschäftskennzahlen noch nicht geprüft – keine strategischen Empfehlungen", null]);
  await ctx.close();
  for (const [variant, expectLage, finding] of [
    ["incomplete", "Geschäftskennzahlen UNVOLLSTÄNDIG", "Verwaltung: Geschäftskennzahlen unvollständig"],
    ["pruef", "Registrierungen enthalten 3 Prüffälle", null],
    ["abw", null, "Parallelbetrieb: Abweichung beim letzten Abgleich"],
    ["fehler", null, "Parallelbetrieb: Abweichung beim letzten Abgleich"],
    ["abwgeld", null, "Parallelbetrieb: Abweichung beim letzten Abgleich"],
  ]) {
    const d = await dev(browser, variant);
    expect((await d.p.evaluate(() => kpiSync())).ok, variant).toBe(true);
    if (expectLage) expect(await d.p.evaluate(() => kpiLageV2().map((b) => b.t).join("\n")), variant).toContain(expectLage);
    expect(await d.p.evaluate(() => (findings().find((f) => f.id === "sys-kpi") || {}).title || null), variant).toBe(finding);
    if (variant === "incomplete") expect((await kv(d.p, "kpi-config")).v2).toMatchObject({ incomplete: true, current: {} }); // nichts geschätzt
    // ab 2.59: Geld-Differenz bekommt eine verständliche Bedeutung mit konkretem Prüfschritt; andere Abweichungen nicht
    const detail = await d.p.evaluate(() => (findings().find((f) => f.id === "sys-kpi") || {}).action || "");
    if (variant === "abwgeld") expect(detail).toMatch(/unerklärte Differenz: zahlungen_30_tage_eur.*fälschlich als Testkonto eingestuft/);
    if (variant === "abw") expect(detail).not.toContain("fälschlich als Testkonto");
    await d.ctx.close();
  }
});

test("Strenge Prüfung: legacy ohne Sperrkennzeichen, Personendaten oder unbekannte Felder → ganze v2-Antwort abgelehnt", async ({ browser }) => {
  const { ctx, p } = await dev(browser, "bad");
  const r = await p.evaluate(() => kpiSync());
  expect(r).toMatchObject({ ok: false, error: "Vergleichswerte ohne Sperrkennzeichen – nichts übernommen" });
  expect((await state(p)).metrics.every((m) => m.entries.length === 0)).toBe(true);
  const res = await p.evaluate(() => {
    const base = () => ({ format: "vivalink-kpis", version: 2, generatedAt: "x", meta: { incomplete: false }, values: [{ key: "kunden_gesamt", date: "2026-12-01", value: 1, source: "verwaltung", status: "ok" }], legacy: [] });
    const t = (f) => {
      const j = base();
      f(j);
      return validateKpisV2(j).ok;
    };
    return [
      t(() => {}),
      t((j) => (j.values[0].email = "person@example.invalid")),
      t((j) => {
        j.values[0].value = 0; // 0 mit „nicht verfügbar“ ist widersprüchlich
        j.values[0].status = "nicht_verfuegbar";
      }),
      t((j) => (j.values[0].value = null)),
      t((j) => (j.meta.comparison = [{ art: "invariante", kennzahl: "max@example.com", alt: 1, neu: 1, differenz: 0, ursache: null, ergebnis: "ok" }])),
      t((j) => (j.meta.comparison = [{ art: "vergleich", kennzahl: "registrierungen_gesamt", alt: 1, neu: 1, differenz: 0, ursache: "frei", ergebnis: "info" }])),
      t((j) => (j.meta.users = [])),
      t((j) => (j.meta.missing = ["fehlende Kennzahl mit Leerzeichen"])),
      t((j) => (j.values[0].source = "max@example.com")),
      t((j) => (j.meta.incomplete = "nein")),
    ];
  });
  expect(res).toEqual([true, false, false, false, false, false, false, false, false, false]);
  await ctx.close();
});

test("Kaltstart: einmalige 503 → genau ein weiterer Versuch, dann Erfolg; bestehendes Gerät ruft nach dem Update ohne neue Kopplung ab", async ({ browser }) => {
  const { ctx, p } = await dev(browser, "503once-" + test.info().project.name + "-" + Date.now()); // je Lauf eindeutig: ein lokal wiederverwendeter Testserver merkt sich bereits gesendete 503
  const urls = [];
  p.on("response", (r) => r.url().includes("/kpis") && urls.push(r.status()));
  expect(await p.evaluate(() => kpiSync())).toMatchObject({ ok: true, format: 2 });
  expect(urls).toEqual([503, 200]);
  await ctx.close();
  // Gerät, das mit einer früheren Version gekoppelt wurde (Zustand ohne „format“): gleicher Zugang, kein neuer Code nötig
  const c2 = await browser.newContext({ serviceWorkers: "block" });
  await c2.addInitScript(() => (window.VL_KPI_URL = "http://127.0.0.1:4173/kpi2/ok"));
  const q = await c2.newPage();
  await q.goto("/");
  await ready(q);
  const old = { token: "ab".repeat(32), since: 1, last: Date.now() - 7 * 3600e3, fails: 0, lastError: null, meta: { excludesTestAccounts: true, excludesDemoMeetups: true, testData: null } };
  await q.evaluate(async (c) => (await kvPut("kpi-config", c), await loadKpiState()), old);
  expect(await q.evaluate(() => kpiAuto())).toContain("Kennzahlen aus der Verwaltung");
  const cfg = await kv(q, "kpi-config");
  expect(cfg).toMatchObject({ token: old.token, since: 1, format: 2 });
  await c2.close();
});

test("Parallelbetrieb: nur Tage mit tatsächlichem Kontrollabruf zählen; Lücke oder Abweichung startet neu; 7 geprüfte Tage = bestanden", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const r = await page.evaluate(() => {
    const at = (d, h = 10) => new Date(`2026-12-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:00:00+01:00`).getTime();
    const ok = (d, h) => ({ at: at(d, h), ok: true });
    const bad = (d, h) => ({ at: at(d, h), ok: false });
    const P = (log, nowDay) => kpiParallel(log, at(nowDay, 20));
    return {
      leer: P([], 3),
      sieben: P([1, 2, 3, 4, 5, 6, 7].map((d) => ok(d)), 7),
      heuteOffen: P([1, 2, 3].map((d) => ok(d)), 4), // heute noch kein Abruf: zählt nicht, bricht aber nicht ab
      luecke: P([ok(1), ok(2), ok(4), ok(5)], 5), // 3.12. ohne Abruf → Neustart ab 4.12.
      gestern: P([ok(1), ok(2)], 4), // 3.12. ohne Abruf, 4.12. noch offen → 0
      abweichung: P([ok(1), ok(2), ok(3), bad(3, 18), ok(4)], 4), // Abweichung am 3.12. (auch wenn ein Abruf ok war)
      mehrfach: P([ok(1, 8), ok(1, 18), ok(2)], 2),
    };
  });
  expect(r.leer).toMatchObject({ day: 0, passed: false });
  expect(r.sieben).toMatchObject({ day: 7, passed: true, since: "2026-12-01" });
  expect(r.heuteOffen).toMatchObject({ day: 3, passed: false });
  expect(r.heuteOffen.days.at(-1)).toEqual({ date: "2026-12-04", status: "offen" });
  expect(r.luecke).toMatchObject({ day: 2, since: "2026-12-04" });
  expect(r.luecke.days.find((d) => d.date === "2026-12-03").status).toBe("ohne_abruf");
  expect(r.gestern).toMatchObject({ day: 0 });
  expect(r.abweichung).toMatchObject({ day: 1, since: "2026-12-04" });
  expect(r.abweichung.days.find((d) => d.date === "2026-12-03").status).toBe("abweichung");
  expect(r.mehrfach).toMatchObject({ day: 2 });
});

test("Parallelbetrieb in der App: jeder v2-Abruf wird mit Abgleich lokal festgehalten; Ansicht „Parallelbetrieb Tag x/7“", async ({ browser }) => {
  const { ctx, p } = await dev(browser, "ok");
  await p.evaluate(() => kpiSync());
  const log = await kv(p, "kpi-parallel");
  expect(log.length).toBe(1);
  expect(log[0]).toMatchObject({ ok: true, fehler: [], unerklaert: [], incomplete: false });
  expect(log[0].comparison.filter((r) => r.art === "invariante").length).toBe(6);
  await p.click('nav button[data-id="more"]');
  await p.click('button[data-a="kpi"]');
  await expect(p.locator("#kpPar")).toContainText("Parallelbetrieb Tag 1/7");
  await expect(p.locator("#kpV2")).toContainText("Registrierungen gesamt (seit Zählbeginn 30.11.2026)");
  await expect(p.locator('#kpV2 .kpv2[data-k="steuerlicher_nettoumsatz_30_tage_eur"]')).toContainText("nicht verfügbar");
  await expect(p.locator('#kpV2 .kpv2[data-k="steuerlicher_nettoumsatz_30_tage_eur"]')).toContainText("kein Umsatzsteuersatz hinterlegt");
  await expect(p.locator("#kpNetto")).toContainText("kein steuerlicher Nettoumsatz");
  // Abweichung → Tag gilt als Abweichung
  await p.evaluate(() => (window.VL_KPI_URL = "http://127.0.0.1:4173/kpi2/abw"));
  await p.evaluate(() => kpiSync());
  await p.click('#sheet button[data-a="close"]');
  await p.click('button[data-a="kpi"]');
  await expect(p.locator("#kpPar")).toContainText("Parallelbetrieb Tag 0/7");
  await expect(p.locator('#kpPar .kpday[data-s="abweichung"]')).toHaveCount(1);
  await ctx.close();
});
