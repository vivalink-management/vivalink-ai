// Ab 2.36.0: normale, zeitlich aufeinanderfolgende Änderungen erscheinen nicht als Konflikt, auch wenn beide Geräte
// vorher denselben Inhalt mit unterschiedlichem Stand hatten (Fall „Nächstes Meetup: unterschiedlich geändert“ vom
// 10.12.2026). Echte parallele Änderungen bleiben Konflikte; „Behalten“ lässt den Konflikt auf dem anderen Gerät nicht
// erneut entstehen. Nur künstliche Daten, Logik direkt im Browser (keine Netzwerkverbindung).
import { test, expect } from "@playwright/test";
import { guard, ready } from "./helpers.mjs";

let g;
test.beforeEach(async ({ page }) => {
  g = await guard(page);
  await page.goto("/");
  await ready(page);
});
test.afterEach(async () => expect(g.errors).toEqual([]));

/* Hilfsfunktionen im Browser: zwei Gerätestände A und B, Zusammenführen über den echten Import-Weg (cleanIncoming → mergeInto). */
const SETUP = `
  window.__dev = (meetup, tasks = []) => ({ ...clone(S), meetup: clone(meetup), tasks: clone(tasks), conflicts: [] });
  window.__merge = (T, from) => mergeInto(T, cleanIncoming(clone({ ...from, v: SCHEMA }), null));
`;

test("Meetup: beide Geräte übernehmen dasselbe Datum unabhängig, danach normale Änderung auf einem Gerät → kein Konflikt", async ({ page }) => {
  const r = await page.evaluate((setup) => {
    new Function(setup)();
    const base = { date: "2026-12-02", place: "", goal: "", note: "", updatedAt: 1000, revs: [] };
    // Beide Geräte setzen unabhängig (z. B. aus der Verwaltung) dasselbe neue Datum – gleicher Inhalt, verschiedener Stand
    const A = __dev({ ...base, date: "2026-12-09", updatedAt: 2000, revs: [1000] });
    const B = __dev({ ...base, date: "2026-12-09", updatedAt: 2500, revs: [1000] });
    const r1 = __merge(A, B); // A sieht B: gleicher Inhalt
    const r2 = __merge(B, A); // B sieht A
    // Danach ändert nur Gerät A (das nächste Meetup ist am 12.12.)
    A.meetup.date = "2026-12-12";
    touch(A.meetup);
    const r3 = __merge(B, A); // B übernimmt die normale Weiterentwicklung
    return { r1: r1.conflicts, r2: r2.conflicts, r3: r3.conflicts, bDate: B.meetup.date, bOpen: B.conflicts.filter((c) => !c.resolved).length, aStamp: A.meetup.revs.includes(2000) && A.meetup.revs.includes(2500) };
  }, SETUP);
  expect(r).toEqual({ r1: 0, r2: 0, r3: 0, bDate: "2026-12-12", bOpen: 0, aStamp: true });
});

test("Gleicher Ablauf, aber B hat A noch nicht gesehen: die Änderung von A ist trotzdem eine Weiterentwicklung, sobald A den Stand von B kannte", async ({ page }) => {
  const r = await page.evaluate((setup) => {
    new Function(setup)();
    const A = __dev({ date: "2026-12-09", place: "", goal: "", note: "", updatedAt: 2000, revs: [1000] });
    const B = __dev({ date: "2026-12-09", place: "", goal: "", note: "", updatedAt: 2500, revs: [1000] });
    __merge(A, B); // nur A hat B gesehen (B war offline)
    A.meetup.date = "2026-12-12";
    touch(A.meetup);
    const res = __merge(B, A);
    return { conflicts: res.conflicts, date: B.meetup.date };
  }, SETUP);
  expect(r).toEqual({ conflicts: 0, date: "2026-12-12" });
});

test("Echte parallele Änderungen bleiben ein Konflikt (nichts wird unbemerkt überschrieben)", async ({ page }) => {
  const r = await page.evaluate((setup) => {
    new Function(setup)();
    const base = { date: "2026-12-09", place: "", goal: "", note: "", updatedAt: 2000, revs: [1000] };
    const A = __dev(base),
      B = __dev(base);
    A.meetup.date = "2026-12-12";
    touch(A.meetup);
    B.meetup.place = "Neuer Ort (künstlich)";
    B.meetup.updatedAt = A.meetup.updatedAt + 50;
    B.meetup.revs = [1000, 2000];
    const res = __merge(A, B);
    const c = A.conflicts[0];
    return { conflicts: res.conflicts, kept: c && c.kept.place, other: c && c.other.date };
  }, SETUP);
  expect(r).toEqual({ conflicts: 1, kept: "Neuer Ort (künstlich)", other: "2026-12-12" });
});

test("Aufgaben: gleicher Inhalt auf zwei Geräten, dann Änderung → kein Konflikt; „Behalten“ erzeugt auf dem anderen Gerät keinen neuen Konflikt", async ({ page }) => {
  const r = await page.evaluate((setup) => {
    new Function(setup)();
    const t = (u, title, revs) => ({ id: "t-x", title, prio: "mittel", area: "App", due: "", done: false, updatedAt: u, revs });
    // 1) gleicher Inhalt, verschiedener Stand → spätere Änderung ist kein Konflikt
    const A = __dev(S.meetup, [t(2000, "Gleich", [1000])]),
      B = __dev(S.meetup, [t(2600, "Gleich", [1000])]);
    __merge(A, B);
    A.tasks[0].title = "Weiter auf A";
    touch(A.tasks[0]);
    const n1 = __merge(B, A).conflicts;
    // 2) echter Konflikt auf Gerät C, dort „Behalten“ → Gerät D übernimmt ohne erneuten Konflikt
    const C = __dev(S.meetup, [t(5000, "Fassung C", [1000])]),
      D = __dev(S.meetup, [t(4000, "Fassung D", [1000])]);
    const n2 = __merge(C, D).conflicts;
    const saved = S;
    S = C; // resolveConflict arbeitet auf dem aktuellen Gerät
    const ok = resolveConflict(C.conflicts[0].id, "keep");
    S = saved;
    const n3 = __merge(D, C).conflicts;
    return { n1, title: B.tasks[0].title, n2, ok, n3, d: D.tasks[0].title, cTitle: C.tasks[0].title };
  }, SETUP);
  expect(r).toEqual({ n1: 0, title: "Weiter auf A", n2: 1, ok: true, n3: 0, d: "Fassung C", cTitle: "Fassung C" });
});
