// Agent 1.21.0 (App 2.58.0, nicht bereitgestellt): Ursache des wachsenden Eingangs bei leerer Warteschlange behoben –
// technische Hinweise mit wechselndem Schlüsselteil (Tag, Version, Anbieter, Lauf) werden zu einer „Familie“
// zusammengefasst: der neueste Stand bleibt, ältere werden nachvollziehbar ersetzt (nichts gelöscht). Externe Nachrichten,
// Belege, Entscheidungen und Vorgänge mit Aktion bleiben unberührt. Dazu: fortlaufende Wochenauswertung nach dem festen
// Messzeitraum mit denselben Zählregeln; der feste Zeitraum bleibt unverändert.
// TESTSZENARIO: nur künstliche Daten, D1 als SQLite, Netz als Attrappe.
import { test, expect } from "@playwright/test";
import { runCron, sha256hex, AGENT_VERSION } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { auftragStore, readOnlyPostfach } from "../server/agent-auftrag-store.mjs";
import { eingangFamilie } from "../server/agent-auftrag.mjs";
import { messungStarten, messen, messungLesen, messungAuswertung, FORTLAUFEND } from "../server/agent-messung.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

test.describe.configure({ mode: "parallel" });
const VID = "c".repeat(32),
  TOK = "d".repeat(64);
const T0 = Date.UTC(2026, 11, 24, 5, 0, 0);
const H = 3600e3,
  D = 864e5;
const ENV = { APP_URL: "https://app.test/", SYNC_URL: "https://sync.test", KI_URL: "https://ki.test", ALLOWED_ORIGIN: "https://vivalink-management.github.io", INTEGRATIONSTEST_AUS: "1" };
const net = async (url) => {
  const p = {
    "https://app.test/js/core.js": 'const APP_VERSION = "2.58.0";',
    "https://app.test/sw.js": 'const VERSION = "2.58.0";',
    "https://app.test/index.html": '<script src="js/app.js?v=2.58.0"></script>',
    "https://sync.test/v1/health": '{"ok":true,"service":"vivalink-sync"}',
    "https://ki.test/v1/ki/status": '{"ok":true}',
  }[url];
  return new Response(p || "", { status: p ? 200 : 404 });
};
async function setup() {
  const env = { AGENT_OWNER: await sha256hex("agent:" + VID), ...ENV };
  const syncDb = sqliteD1();
  await d1Store(syncDb).put("v:" + VID, { th: await sha256hex(TOK), version: 1, blob: "{}" });
  const agentDb = sqliteD1();
  return { store: agentStore(agentDb), vaultStore: readOnlyVault(syncDb), auftraege: auftragStore(agentDb), postfach: readOnlyPostfach(syncDb), env, fetch: net, connectors: {} };
}

test("Version 1.22.0 (Stand der Fassung 1.21.0 weiter gültig)", () => {
  expect(AGENT_VERSION).toBe("1.22.0");
});

test("1.21.0 Familien: Schlüssel ohne wechselnden Teil; alles andere ohne Familie", () => {
  expect(eingangFamilie({ idem: "appstore:bewertung:2026-12-20" })).toBe("f|appstore:bewertung");
  expect(eingangFamilie({ idem: "appstore:version:1.2" })).toBe("f|appstore:version");
  expect(eingangFamilie({ idem: "web_anbieter:web:Cloudflare" })).toBe("f|web_anbieter:web");
  expect(eingangFamilie({ idem: "web_domain:web:beispiel.test" })).toBe("f|web_domain:web");
  expect(eingangFamilie({ idem: "technik:auftrag:vp_abc:https://lauf/1" })).toBe("f|technik:auftrag:vp_abc");
  expect(eingangFamilie({ idem: "technik:e123:fehlgeschlagen" })).toBe("f|technik:e123");
  expect(eingangFamilie({ idem: "wartung:ki_token:2027-01-01" })).toBe("f|wartung:ki_token");
  // gleich bleibende Schlüssel (gesundheit:*, web_pruefung:*) erneuern sich ohnehin selbst; E-Mails nie
  expect(eingangFamilie({ idem: "gesundheit:web_links:k" })).toBeNull();
  expect(eingangFamilie({ idem: "email:abc" })).toBeNull();
  expect(eingangFamilie({ idem: "auftrag:e:x" })).toBeNull();
});

test("1.21.0 Eingang: ältere technische Stände durch den neuesten ersetzt (nachvollziehbar, nichts gelöscht); E-Mails, Belege, Entscheidungen und Aktionen unberührt", async () => {
  const deps = await setup();
  const add = (id, idem, titel, alterH, extra = {}) => deps.store.addItem({ id, idem, area: "technik", status: "offen", prio: 1, created: T0 - alterH * H, updated: T0 - alterH * H, titel, detail: "künstlich", sev: 1, extern: false, quelle: "agent", action: { type: "hinweis" }, expires: T0 + 10 * D, ...extra });
  await add("b1", "appstore:bewertung:2026-12-21", "App Store: Bewertung 4,1 (3)", 72);
  await add("b2", "appstore:bewertung:2026-12-22", "App Store: Bewertung 4,2 (4)", 48);
  await add("b3", "appstore:bewertung:2026-12-23", "App Store: Bewertung 4,3 (5)", 24);
  await add("k1", "technik:auftrag:vp_test:lauf1", "Entwicklungsauftrag ohne Lösung [vp_test]", 30, { quelle: "ki" });
  await add("k2", "technik:auftrag:vp_test:lauf2", "Entwicklungsauftrag umgesetzt (Entwurf) [vp_test]", 5, { quelle: "ki" });
  await add("m1", "email:r1", "Rechnung oder Beleg: „Rechnung 1“", 50, { extern: true, quelle: "email", action: null, area: "email" });
  await add("m2", "email:r2", "Rechnung oder Beleg: „Rechnung 1“", 40, { extern: true, quelle: "email", action: null, area: "email" });
  await add("a1", "appstore:version:1.0", "App Store: Version 1.0", 60, { action: { type: "aufgabe_anlegen", args: {} } });
  await add("a2", "appstore:version:1.1", "App Store: Version 1.1", 10, { action: { type: "aufgabe_anlegen", args: {} } });
  await runCron(deps, { now: T0 + 10 * 60e3 });
  const offen = (await deps.store.listItems({ statuses: ["offen"] })).map((i) => i.id);
  expect(offen).toContain("b3"); // neuester Stand bleibt
  expect(offen).not.toContain("b1");
  expect(offen).not.toContain("b2");
  expect(offen).toContain("k2");
  expect(offen).not.toContain("k1");
  // externe Nachrichten (Belege) und Vorgänge mit Aktion nie
  expect(offen).toEqual(expect.arrayContaining(["m1", "m2", "a1", "a2"]));
  // nachvollziehbar: Grund mit Verweis auf den neuesten Stand; ersetzte Vorgänge bleiben gespeichert
  const alt = await deps.store.getItem("b1");
  expect(alt).toBeTruthy();
  expect(alt.status).not.toBe("offen");
  const log = await deps.store.readLog(0, 500);
  expect(log.some((e) => /durch neueren Stand ersetzt: „App Store: Bewertung 4,3/.test(e.grund || ""))).toBe(true);
  const E = (await deps.store.getMeta("eingang:analyse")).v;
  expect(E.ersetzt).toBe(3);
  expect(E.zusammengefuehrt).toBe(0);
  expect(E.kurz).toMatch(/3 ältere technische Stände ersetzt/);
  expect(E.unterschied).toMatch(/Warteschlange = Aufträge, die der Agent selbst noch bearbeitet/);
  // weitere Läufe: nichts wird doppelt ersetzt, der neueste Stand bleibt offen
  await runCron(deps, { now: T0 + 25 * 60e3 });
  await runCron(deps, { now: T0 + 7 * H });
  const log2 = await deps.store.readLog(0, 1000);
  expect(log2.filter((e) => /durch neueren Stand ersetzt/.test(e.grund || "")).length).toBe(3);
  const offen2 = (await deps.store.listItems({ statuses: ["offen"] })).map((i) => i.id);
  expect(offen2).toEqual(expect.arrayContaining(["b3", "k2", "m1", "m2", "a1", "a2"]));
});

test("1.21.0 fortlaufende Messung: Wochen nach dem festen Zeitraum, gleiche Zählregeln; fester Zeitraum und Beginn unverändert", async () => {
  const store = agentStore(sqliteD1());
  const START = Date.UTC(2026, 11, 16, 23, 31, 7);
  const c = (now) => ({ now, store });
  await messungStarten(c(START));
  await messen(c(START + 3 * D), "selbstErledigt", 1, "echt"); // 19.12. – im festen Zeitraum
  await messen(c(Date.UTC(2026, 11, 24, 10)), "selbstErledigt", 2, "echt"); // 24.12. – Woche 1
  await messen(c(Date.UTC(2026, 11, 25, 10)), "eingriff", 1, "echt");
  await messen(c(Date.UTC(2026, 11, 25, 11)), "lagebild", 5, "routine");
  const fest1 = await messungAuswertung(c(Date.UTC(2026, 11, 26, 12)));
  const L = await messungLesen(c(Date.UTC(2026, 11, 26, 12)));
  expect(L.fortlaufend.length).toBe(1);
  const w1 = L.fortlaufend[0];
  expect(w1).toMatchObject({ woche: 1, von: "2026-12-23", bis: "2026-12-29", fertig: false });
  expect(w1.echt.selbstErledigt).toBe(2);
  expect(w1.echt.eingriffe).toBe(1);
  expect(w1.routineGesamt).toBe(5);
  expect(w1.tageOhneDaten).toBe(2); // 23.12. und 26.12. ohne Aufzeichnung → unbekannt, nicht 0
  // fester Zeitraum: unverändert (nur das eine Ereignis vom 19.12.), Beginn nie neu gesetzt
  expect(fest1.echt.selbstErledigt).toBe(1);
  expect((await store.getMeta("messung:start")).v.at).toBe(START);
  // nach 6 Wochen höchstens die letzten FORTLAUFEND.wochen Wochen, jede abgeschlossene als fertig gekennzeichnet
  const L6 = await messungLesen(c(Date.UTC(2027, 0, 30, 12)));
  expect(L6.fortlaufend.length).toBe(FORTLAUFEND.wochen);
  expect(L6.fortlaufend.slice(0, -1).every((w) => w.fertig)).toBe(true);
  expect(L6.fortlaufend[L6.fortlaufend.length - 1].woche).toBe(6);
  const fest2 = await messungAuswertung(c(Date.UTC(2027, 0, 30, 12)));
  expect(fest2.echt).toEqual(fest1.echt);
});
