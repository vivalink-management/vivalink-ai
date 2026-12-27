// ab 2.59: Fehlerlage der automatischen Prüfläufe (js/ci.js) – Einordnung, Zusammenfassung, Priorität, Wirkungsprüfung,
// Übergabe-Beobachtung ohne Lösung, Abruf mit Abstand und Anzeige in der App. Nur künstliche Läufe (nachgebildete
// öffentliche GitHub-Antworten), keine echte Abfrage.
import { test, expect } from "@playwright/test";
import { ready, guard } from "./helpers.mjs";

const T0 = Date.parse("2026-12-27T12:00:00Z");
const at = (h) => new Date(T0 - h * 3600e3).toISOString();
let n = 100;
const run = (name, conclusion, h, sha, extra = {}) => ({ id: ++n, name, run_number: n, event: "schedule", status: "completed", conclusion, created_at: at(h), head_sha: sha, html_url: "https://example.invalid/run/" + n, ...extra });
const testAnn = (pj, line, msg) => ({ path: "tests/update-testdaten.spec.mjs", start_line: line, annotation_level: "failure", title: `[${pj}] › tests/update-testdaten.spec.mjs:47:1 › Update`, message: msg });

function fixture() {
  n = 100;
  const runs = [];
  const details = {};
  const fail = (r, ann, step = "Tests (Desktop, iPhone, iPad)") => {
    runs.push(r);
    details[r.id] = { jobs: [{ id: r.id * 10, name: "test", conclusion: "failure", steps: [{ name: "Set up job", conclusion: "success" }, { name: step, conclusion: "failure" }] }], ann };
  };
  // 1) unzuverlässiger Test: rot auf Stand A, danach auf demselben Stand A grün (Zahlen in der Meldung unterscheiden sich)
  fail(run("Tests", "failure", 30, "aaa"), [testAnn("webkit-iphone", 69, "Error: Service Worker nach 30 s nicht bereit (installierend)")]);
  runs.push(run("Tests", "success", 29, "aaa"));
  fail(run("Tests", "failure", 10, "bbb"), [testAnn("webkit-ipad", 69, "Error: Service Worker nach 31 s nicht bereit (installierend)")]);
  runs.push(run("Tests", "success", 9, "bbb"));
  // 2) Infrastruktur: Einrichtung gescheitert, keine Tests
  fail(run("Tests", "failure", 50, "ccc"), [{ path: ".github", start_line: 98, annotation_level: "failure", title: "Infrastruktur", message: "Systempakete der Browser konnten in 2 Versuchen nicht geladen werden" }], "Browser einrichten");
  // 3) Produktion offen: Live-Prüfung zuletzt rot
  runs.push(run("Live-Prüfung", "success", 20, "bbb"));
  fail(run("Live-Prüfung", "failure", 2, "bbb"), [], "Veröffentlichte App prüfen");
  // 3b) Produktion, nur von Hand gestartet und nie wiederholt → sichtbar, aber kein Alarm (Stufe 2)
  fail(run("Live-Prüfung KI", "failure", 140, "aaa", { event: "workflow_dispatch" }), [], "Live-Prüfung KI (ohne KI-Aufruf)");
  // 4) Selbstdiagnose: früher rot, danach 5× grün → bestätigt behoben
  fail(run("Selbstdiagnose", "failure", 100, "aaa"), [], "Live-Systeme prüfen (nur lesend)");
  for (let i = 0; i < 5; i++) runs.push(run("Selbstdiagnose", "success", 90 - i * 12, "aaa"));
  // 5) außerhalb von 7 Tagen: zählt nicht
  fail(run("Tests", "failure", 24 * 8, "old"), [testAnn("webkit-iphone", 5, "Error: alt")]);
  return { runs: runs.sort((a, b) => b.created_at.localeCompare(a.created_at)), details };
}

test.describe("Fehlerlage der Prüfläufe (2.59)", () => {
  test("Einordnung, Zusammenfassung, Priorität, Wirkungsprüfung und Übergabe ohne Lösung", async ({ page }) => {
    await guard(page);
    await page.goto("/");
    await ready(page);
    const r = await page.evaluate(([d, now]) => {
      const l = ciLage(d, now);
      const sw = l.fehler.find((f) => f.ort === "tests/update-testdaten.spec.mjs:69");
      return { l, sw, auftrag: ciAuftrag(sw), befund: ciBefund(l), ohneOrt: ciAuftrag(l.fehler.find((f) => f.art === "infrastruktur")) };
    }, [fixture(), T0]);
    const { l, sw } = r;
    // zwei rote Läufe mit unterschiedlichen Zahlen in der Meldung → EIN Fehler, beide Geräteprofile
    expect(sw).toMatchObject({ art: "test", anzahl: 2, unzuverlaessig: true, status: "beobachten", prio: 2, korrekturGeeignet: true });
    expect(sw.projekte.sort()).toEqual(["webkit-ipad", "webkit-iphone"]);
    expect(sw.einordnung).toContain("Unzuverlässiger Test");
    expect(l.fehler.find((f) => f.art === "infrastruktur")).toMatchObject({ prio: 3, korrekturGeeignet: false });
    expect(l.fehler.find((f) => f.workflow === "Live-Prüfung")).toMatchObject({ art: "produktion", status: "offen", prio: 1 });
    expect(l.fehler.find((f) => f.workflow === "Live-Prüfung KI")).toMatchObject({ art: "produktion", status: "offen", manuell: true, prio: 2 });
    expect(l.fehler.find((f) => f.workflow === "Live-Prüfung KI").einordnung).toContain("von Hand gestartet");
    // „grün“ allein ist nicht behoben: erst nach 5 Folgeläufen ohne Rückfall
    expect(l.fehler.find((f) => f.workflow === "Selbstdiagnose")).toMatchObject({ status: "bestaetigt_behoben", gruenDanach: 5 });
    expect(l.fehler.some((f) => f.meldung === "Error: alt")).toBe(false); // älter als 7 Tage
    expect(l.fehler[0].prio).toBe(1); // Produktion zuerst
    expect(l.dringend).toBe(1);
    // Übergabe an die KI-Korrektur: nur Beobachtung, Ort und Verlauf – keine Lösung, keine Zeitangaben-Erhöhung o. Ä.
    expect(r.auftrag.fehlerkennung).toBe("ci:tests/update-testdaten.spec.mjs:69");
    expect(r.auftrag.beschreibung).toContain("Service Worker nach");
    expect(r.auftrag.beschreibung).toContain("auf demselben Programmstand auch bestanden");
    expect(r.auftrag.beschreibung).not.toMatch(/swReady|Installation abwarten|reloadReady|Lösung|beheben durch|Zeitgrenze erhöhen/i);
    expect(r.auftrag.beschreibung.length).toBeLessThanOrEqual(600);
    expect(r.ohneOrt).toBeNull(); // Infrastruktur wird nicht als Codekorrektur übergeben
    expect(r.befund).toMatchObject({ sev: 3, title: "Live-Prüfung fehlgeschlagen: Live-Prüfung" });
  });

  test("Abruf nur mit Abstand, Fehler beim Abruf behält alte Lage, Anzeige auf Startseite und in der Diagnose", async ({ page }) => {
    const { errors } = await guard(page);
    let anfragen = 0;
    let status = 200;
    const d = fixture();
    // Startzeit der Seite auf T0 stellen, damit die nachgebildeten Läufe im 7-Tage-Fenster liegen
    await page.clock.install({ time: T0 });
    await page.addInitScript(() => (window.VL_CI_URL = location.origin + "/ci-attrappe"));
    await page.route("**/ci-attrappe/**", (q) => {
      anfragen++;
      const u = new URL(q.request().url());
      if (status !== 200) return q.fulfill({ status, body: "{}" });
      let body;
      if (u.pathname.endsWith("/actions/runs")) body = { workflow_runs: d.runs };
      else if (/\/runs\/(\d+)\/jobs$/.test(u.pathname)) body = { jobs: d.details[u.pathname.match(/runs\/(\d+)/)[1]].jobs };
      else if (/\/check-runs\/(\d+)\/annotations$/.test(u.pathname)) body = d.details[Math.floor(Number(u.pathname.match(/check-runs\/(\d+)/)[1]) / 10)].ann;
      else body = {};
      return q.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    });
    await page.goto("/");
    await ready(page);
    const l = await page.evaluate(() => ciAktualisieren(true));
    expect(l.dringend).toBe(1);
    const erste = anfragen;
    expect(erste).toBeGreaterThan(1);
    expect(erste).toBeLessThanOrEqual(1 + 6 + 12); // Läufe + höchstens 6 Jobs + je 2 Anmerkungen
    // innerhalb von 2 Stunden: keine neue Anfrage
    await page.evaluate(() => ciAktualisieren());
    expect(anfragen).toBe(erste);
    // Befund auf der Startseite (ohne GitHub ansehen zu müssen)
    await page.evaluate(() => render());
    expect(await page.evaluate(() => (findings().find((f) => f.id === "sys-ci") || {}).title)).toBe("Live-Prüfung fehlgeschlagen: Live-Prüfung");
    // Abfragegrenze/Netzfehler: alte Lage bleibt, als veraltet gekennzeichnet
    status = 403;
    const l2 = await page.evaluate(() => ciAktualisieren(true));
    expect(l2.dringend).toBe(1);
    expect(l2.abrufFehler).toBe("HTTP 403");
    // Lage übersteht einen Neustart (Zwischenspeicher)
    expect((await page.evaluate(() => kvGet("ci-lage"))).fehler.length).toBeGreaterThan(2);
    // Diagnose zeigt die Einordnung
    await page.click('nav button[data-id="more"]');
    await page.click('button[data-a="diag"]');
    await expect(page.locator("#sheet")).toContainText("Automatische Prüfläufe");
    await expect(page.locator('#sheet [data-ci="offen"]').first()).toContainText("Produktion");
    await expect(page.locator('#sheet [data-ci="bestaetigt_behoben"]')).toContainText("bestätigt behoben");
    expect(errors.filter((e) => !/ci_abruf|403/.test(e))).toEqual([]);
  });

  test("Ohne Adresse (Tests, Testversion) wird nie abgefragt", async ({ page }) => {
    const { external } = await guard(page); // blockiert und protokolliert jede fremde Anfrage
    await page.goto("/");
    await ready(page);
    expect(await page.evaluate(() => window.VL_CI_URL)).toBe("");
    expect(await page.evaluate(async () => (await ciAktualisieren(true)) === null || !(await ciAktualisieren(true)).stand)).toBe(true);
    await page.waitForTimeout(3500); // Start-Aufruf nach 3 s
    expect(external.filter((u) => u.includes("api.github.com"))).toEqual([]);
  });
});
