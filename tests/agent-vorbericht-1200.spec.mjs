// Agent 1.20.0 (vorbereitet, Gründer-Zustimmung zur Regel am 22.12.2026, Bereitstellung erst nach Freigabe):
// Wochen-Vorbericht innerhalb der Woche höchstens einmal je Tag neu und nur bei wesentlicher Änderung –
// rein regelbasiert, ohne Netz- oder KI-Aufruf.
import { test, expect } from "@playwright/test";
import { vorberichtLauf, vorberichtKern, wochenVorbericht, VORBERICHT } from "../server/agent-vorbericht.mjs";

const z = (over = {}) => ({
  v: 2, phase: "store", ziele: ["meetup"], schwerpunkte: [{ thema: "meetup", rang: 1, selbst: false }],
  aufgaben: [{ kategorie: "app", offen: 2, ueberfaellig: 0, naechsteFrist: "2026-12-20" }], fristen: [],
  zaehler: { aufgabenOffen: 2, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 },
  kennzahlen: { registrierungenEcht: 3, aktiveNutzer: 2, meetupAnmeldungen: 1, stand: "2026-12-03", trend: "gleich" },
  marketing: { ziel: "bekanntheit", entwuerfeGeplant14: 2, veroeffentlicht30: 3 },
  massnahmen: { wirksam: 1, unwirksam: 0, offen: 0, ohneBewertung: 0 },
  aktualitaet: { kennzahlen: "2026-12-03", aufgaben: "2026-12-03" }, ...over,
});
// Kontext ohne fetch/ki: jeder Netz- oder KI-Zugriff würde mit TypeError scheitern
function ctx(now) {
  const meta = new Map(), log = [];
  const c = { now, store: { getMeta: async (k) => (meta.has(k) ? { v: meta.get(k) } : null), putMeta: async (k, v) => void meta.set(k, v) }, protokoll: async (e) => void log.push(e) };
  return { c, meta, log };
}
const T0 = Date.UTC(2026, 11, 3, 5, 0, 0), D = 864e5;

test("1.20.0 Kern: reine Zahlenänderung ist unwesentlich, andere Einschätzung oder neue Aussage ist wesentlich", () => {
  const a = wochenVorbericht(z(), "2026-12-03", T0);
  const b = wochenVorbericht(z({ zaehler: { aufgabenOffen: 3, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 } }), "2026-12-04", T0 + D);
  const w = wochenVorbericht(z({ zaehler: { aufgabenOffen: 5, aufgabenUeberfaellig: 1, entwuerfeOffen: 0, entscheidungenOffen: 0 } }), "2026-12-04", T0 + D);
  expect(vorberichtKern(a)).toBe(vorberichtKern(b));
  expect(vorberichtKern(a)).not.toBe(vorberichtKern(w));
  expect(vorberichtKern(null)).toBe("");
});

test("1.20.0 Lauf: unverändert → nichts; unwesentlich → vermerkt; wesentlich am Folgetag → genau eine Aktualisierung; gleicher Tag → nicht erneut; kein Netz, keine KI", async () => {
  const { c, meta, log } = ctx(T0);
  expect(c.fetch).toBeUndefined();
  expect((await vorberichtLauf(c, { zf: z(), heute: "2026-12-03" })).neu).toBe(true);
  const erst = meta.get(VORBERICHT.schluessel);
  c.now = T0 + 3600e3;
  expect(await vorberichtLauf(c, { zf: z(), heute: "2026-12-03" })).toMatchObject({ neu: false, grund: "diese Woche bereits erstellt" });
  const wes = z({ zaehler: { aufgabenOffen: 5, aufgabenUeberfaellig: 1, entwuerfeOffen: 0, entscheidungenOffen: 0 } });
  expect(await vorberichtLauf(c, { zf: wes, heute: "2026-12-03" })).toMatchObject({ neu: false, grund: "heute bereits erstellt" });
  c.now = T0 + D;
  const unw = z({ zaehler: { aufgabenOffen: 3, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 } });
  expect(await vorberichtLauf(c, { zf: unw, heute: "2026-12-04" })).toMatchObject({ neu: false, grund: "keine wesentliche Änderung" });
  expect(meta.get(VORBERICHT.schluessel).erstellt).toBe(erst.erstellt);
  const r = await vorberichtLauf(c, { zf: wes, heute: "2026-12-04" });
  expect(r).toMatchObject({ neu: true, aktualisiert: 1 });
  const neu = meta.get(VORBERICHT.schluessel);
  expect(neu).toMatchObject({ tag: "2026-12-04", erstellt: T0 + D, ersterstellt: erst.erstellt, aktualisiert: 1 });
  c.now = T0 + D + 3600e3;
  const noch = z({ zaehler: { aufgabenOffen: 7, aufgabenUeberfaellig: 4, entwuerfeOffen: 0, entscheidungenOffen: 0 } });
  expect(await vorberichtLauf(c, { zf: noch, heute: "2026-12-04" })).toMatchObject({ neu: false, grund: "heute bereits erstellt" });
  // zweite Aktualisierung erst am nächsten Tag, Zähler steigt
  c.now = T0 + 2 * D;
  expect(await vorberichtLauf(c, { zf: noch, heute: "2026-12-05" })).toMatchObject({ neu: true, aktualisiert: 2 });
  expect(meta.get(VORBERICHT.schluessel).ersterstellt).toBe(erst.erstellt);
  expect(log.map((e) => e.was)).toEqual(["Wochen-Vorbericht erstellt", "Wochen-Vorbericht aktualisiert (wesentliche Änderung)", "Wochen-Vorbericht aktualisiert (wesentliche Änderung)"]);
  // höchstens 7 Erstellungen je Woche (1 + 6 Tage) – nie mehr als eine je Tag
});

test("1.20.0 neue Woche: neuer Vorbericht ohne Übernahme der Aktualisierungszählung", async () => {
  const { c, meta } = ctx(T0);
  await vorberichtLauf(c, { zf: z(), heute: "2026-12-03" });
  c.now = T0 + D;
  await vorberichtLauf(c, { zf: z({ zaehler: { aufgabenOffen: 5, aufgabenUeberfaellig: 1, entwuerfeOffen: 0, entscheidungenOffen: 0 } }), heute: "2026-12-04" });
  c.now = T0 + 4 * D;
  expect((await vorberichtLauf(c, { zf: z(), heute: "2026-12-07" })).neu).toBe(true);
  const v = meta.get(VORBERICHT.schluessel);
  expect(v.woche).toBe("2026-W50");
  expect(v.aktualisiert).toBeUndefined();
  expect(v.ersterstellt).toBeUndefined();
});
