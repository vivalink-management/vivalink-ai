// 2.52 Geschäftsschwächen aus docs/PRUEFUNG-2.51.md behoben: Kennzahlbewertung (Ist, Ziel, Entwicklung, Datenqualität,
// Dringlichkeit; fehlend ≠ 0), Lagebild nach Inhalt, tatsächliche Serie statt „seit 3 Messungen“, Ursachenanalyse mit
// Belegen dafür/dagegen, Zusammenhänge ohne Ursachenbehauptung, Pakete ohne Dubletten, Priorität nach Frist,
// Vorabprüfung vor dem Meetup, fertige Arbeitsergebnisse, Entlastungsmessung ohne Doppelzählung, lokaler Chat „warum“.
// Nur künstliche, gekennzeichnete Daten (TESTSZENARIO).
import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";

async function szenario(page, { ortAufgabe = true, mitWeb = false } = {}) {
  await open(page);
  await page.evaluate(
    async ({ ortAufgabe, mitWeb }) => {
      const d = (n) => addDays(today(), n);
      const now = Date.now();
      const t = (o) => ({ prio: "mittel", area: "Organisation", due: "", after: "", done: false, updatedAt: now, ...o });
      S.tasks = S.tasks.filter((x) => !/^ts-/.test(x.id)); // zweiter Aufruf im selben Test: nur die neuen Szenariodaten
      if (ortAufgabe) S.tasks.push(t({ id: "ts-ort", title: "TESTSZENARIO: Ort für das Meetup bestätigen", due: d(-2), prio: "hoch", area: "Meetup" }));
      S.tasks.push(
        t({ id: "ts-preis", title: "TESTSZENARIO: Preis für Mitgliedschaft festlegen", due: d(4), prio: "hoch", area: "Finanzen", decision: true, why: "Einführung geplant" }),
        t({ id: "ts-x", title: "TESTSZENARIO: Feedback auswerten", due: d(5), area: "Meetup" }),
      );
      const e = (id, n, v) => ({ id, date: d(n), value: v, status: "confirmed", src: "manuell", note: "TESTSZENARIO", updatedAt: now });
      const set = (key, goal, entries) => {
        const m = S.metrics.find((x) => x.key === key);
        (m.goal = goal), (m.entries = entries);
      };
      set("reg_week", "20", [e("w1", -42, 14), e("w2", -35, 13), e("w3", -28, 11), e("w4", -21, 10), e("w5", -14, 9), e("w6", -7, 8), e("w7", 0, 7)]);
      set("ig_fol", "", [e("f1", -28, 310), e("f2", -14, 312), e("f3", -1, 311)]);
      if (mitWeb) set("web", "", [e("v1", -42, 400), e("v2", -35, 410), e("v3", -28, 405), e("v4", -21, 420), e("v5", -14, 415), e("v6", -7, 425), e("v7", 0, 430)]);
      S.meetup = { date: d(6), place: "", goal: "20", note: "TESTSZENARIO", updatedAt: now };
      await save();
      FIND_MEMO = null;
      render();
    },
    { ortAufgabe, mitWeb },
  );
}

test("Kennzahlbewertung: Ist, Ziel, Serie, Prognose, Datenqualität; fehlender Wert oder fehlendes Ziel ist nie 0", async ({ page }) => {
  await szenario(page);
  const r = await page.evaluate(() => {
    const m = S.metrics.find((x) => x.key === "reg_week");
    const leer = S.metrics.find((x) => x.key === "attend");
    leer.entries = [];
    leer.goal = "";
    return { b: kennzahlBewertung(m), leer: kennzahlBewertung(leer), lage: kennzahlenLage() };
  });
  expect(r.b).toMatchObject({ ist: 7, ziel: 20, abweichung: -65, st: "kritisch", datenqualitaet: "gut" });
  expect(r.b.serie.schlecht).toBe(6);
  expect(r.b.dringlichkeit).toBeGreaterThanOrEqual(4);
  const arten = new Set(r.b.aussagen.map((a) => a.art));
  for (const a of ["fakt", "schluss", "prognose"]) expect(arten.has(a)).toBe(true);
  expect(r.b.aussagen.find((a) => a.art === "prognose").t).toMatch(/Fortschreibung, keine Vorhersage/);
  // Fehlend: unbekannt, nicht 0, kein Rückgang
  expect(r.leer).toMatchObject({ ist: null, st: "unbekannt", dringlichkeit: 0, ziel: null });
  expect(r.leer.aussagen[0].t).toMatch(/nicht als 0/);
  expect(r.lage.st).toBe("bad");
  expect(r.lage.text).toMatch(/Neue Registrierungen pro Woche -65 % zum Ziel, 6× in Folge gesunken/);
});

test("Lagebild: „Kennzahlen“ ist nicht mehr „in Ordnung“, wenn eine Kennzahl weit unter dem Ziel liegt und fällt", async ({ page }) => {
  await szenario(page);
  const k = await page.evaluate(() => lageBereiche().find((b) => b.k === "kpi"));
  expect(k.st).toBe("bad");
  expect(k.text).toMatch(/-65 % zum Ziel/);
  expect(k.text).toMatch(/letzter eigener Wert vom/);
  // Gegenprobe: Ziel erreicht und steigend → in Ordnung
  const ok = await page.evaluate(() => {
    const m = S.metrics.find((x) => x.key === "reg_week");
    m.goal = "5";
    m.entries.forEach((e, i) => (e.value = 5 + i));
    S.metrics.find((x) => x.key === "ig_fol").entries = [];
    return lageBereiche().find((b) => b.k === "kpi");
  });
  expect(ok.st).toBe("ok");
});

test("Trend-Befund nennt die tatsächliche Zahl ungünstiger Messungen statt fest „seit 3 Messungen“", async ({ page }) => {
  await szenario(page);
  const f = await page.evaluate(() => findings().find((x) => x.id === "m-tr-reg_week"));
  expect(f.title).toBe("Neue Registrierungen pro Woche: sinkt 6× in Folge (7 Messungen)");
  expect(f.why[0]).toBe("Letzte Werte: 14 → 13 → 11 → 10 → 9 → 8 → 7.");
});

test("Ursachenanalyse: konkurrierende Erklärungen mit Belegen dafür/dagegen; „Saison“ ohne Vorjahr nur offen; keine Instagram-Pauschale", async ({ page }) => {
  await szenario(page);
  const U = await page.evaluate(() => ursachenAnalyse("reg_week"));
  const h = Object.fromEntries(U.hypothesen.map((x) => [x.id, x]));
  expect(h.meetup_angebot.fuer.join(" ")).toMatch(/ohne Ort/);
  expect(h.reichweite.fuer.join(" ")).toMatch(/Instagram-Follower stagniert/);
  expect(h.saison.fuer).toEqual([]);
  expect(h.saison.urteil).toBe("offen – Daten fehlen");
  expect(h.saison.fehlt.join(" ")).toMatch(/Vorjahres/);
  expect(h.ziel_zu_hoch.fuer.join(" ")).toMatch(/Bester bisheriger Wert 14, Ziel 20/);
  expect(U.fehlt.join(" ")).toMatch(/Website-Besucher/);
  // Empfehlungen folgen den Belegen: vorhandene Ort-Aufgabe statt neuem Vorschlag; kein generischer Zusatzbeitrag
  const f = await page.evaluate(() => enrich(findings().find((x) => x.id === "m-go-reg_week")));
  expect(f.measures.map((m) => m.t).join(" | ")).not.toMatch(/Zusätzlichen Instagram-Beitrag/);
  expect(f.measures[0].t).toMatch(/Vorhandene Aufgabe „TESTSZENARIO: Ort für das Meetup bestätigen“ erledigen/);
  expect(f.causes.join(" ")).toMatch(/durch Daten gestützt/);
  expect(f.causes.join(" ")).not.toMatch(/^Saisonale Schwankung$/);
});

test("Zusammenhänge: wochenweise Veränderungen, als statistischer Zusammenhang gekennzeichnet; Gegenbeleg aus Besucherzahlen", async ({ page }) => {
  await szenario(page, { mitWeb: true });
  const r = await page.evaluate(() => ({ Z: zusammenhaenge(), U: ursachenAnalyse("reg_week") }));
  const z = r.Z.find((x) => x.quelle === "web" && x.ziel === "reg_week");
  expect(z.wochen).toBe(7);
  expect(z.text).toMatch(/kein Ursachenbeweis/);
  // Besucher steigen, Registrierungen fallen → Anmeldeweg gestützt, Reichweite über die Webseite eher widerlegt
  const h = Object.fromEntries(r.U.hypothesen.map((x) => [x.id, x]));
  expect(h.anmeldeweg.fuer.join(" ")).toMatch(/das Interesse bleibt, die Umwandlung sinkt/);
  expect(h.reichweite.gegen.join(" ")).toMatch(/Website-Besucher wächst/);
});

test("Pakete: eine Kennzahl = ein Paket (Belege zusammengeführt), Frist-Entscheidung vor Grundwissen, Recherche nur einmal", async ({ page }) => {
  await szenario(page);
  const P = await page.evaluate(() => arbeitspakete());
  const reg = P.filter((p) => p.metric === "reg_week");
  expect(reg.length).toBe(1);
  expect(reg[0].zusammengefasst.join(" ")).toMatch(/sinkt 6× in Folge|65 % unter dem Ziel/);
  expect(reg[0].belege.length).toBeGreaterThan(2);
  const ids = P.map((p) => p.id);
  expect(ids).toContain("ap-dec-ts-preis");
  const g = ids.indexOf("ap-g-gap");
  if (g >= 0) expect(ids.indexOf("ap-dec-ts-preis")).toBeLessThan(g);
  expect(P.find((p) => p.id === "ap-dec-ts-preis").prioGrund).toMatch(/Entscheidung fällig in 4 Tagen/);
  // jede Rechercheart nur einmal als „nötig“
  const arten = P.filter((p) => p.recherche.noetig).map((p) => p.recherche.art);
  expect(new Set(arten).size).toBe(arten.length);
  // Wochenbericht: fehlende Informationen ohne Dubletten, Kennzahl nur einmal unter „Probleme“
  const A = await page.evaluate(() => wbAbschnitte());
  expect(new Set(A.fehlend).size).toBe(A.fehlend.length);
  expect(A.probleme.filter((x) => /Registrierungen/.test(x)).length).toBe(1);
  expect(A.lage.join(" ")).toMatch(/Kennzahlen: Neue Registrierungen pro Woche -65 % zum Ziel/);
});

test("Meetup: vorhandene Ort-Aufgabe wird verknüpft (kein zweiter Vorschlag); Vorabprüfung liegt vor dem Meetup, Wirkungsprüfung danach", async ({ page }) => {
  await szenario(page);
  const r = await page.evaluate(() => ({ P: arbeitspakete(), mt: S.meetup.date, t: today() }));
  const ort = r.P.find((p) => p.fid === "mt-ms");
  expect(ort, "Meetup-Paket bleibt trotz vorhandener Aufgabe sichtbar").toBeTruthy();
  expect(ort.status).toBe("vorhanden");
  expect(ort.verknuepft.id).toBe("ts-ort");
  expect(ort.empfehlung.t).toMatch(/Vorhandene Aufgabe/);
  expect(ort.ergebnis.art).toBe("briefing");
  expect(ort.ergebnis.text).toMatch(/Platz für mindestens 24 Personen/);
  for (const p of r.P.filter((p) => p.pruef.vorab)) {
    expect(p.pruef.vorab.am < r.mt, p.id + ": Vorabprüfung vor dem Meetup").toBe(true);
    expect(p.pruef.vorab.am >= r.t).toBe(true);
  }
  const su = r.P.find((p) => p.metric === "signups");
  if (su) expect(su.pruef.bis > r.mt).toBe(true);
  // Ohne vorhandene Aufgabe: Paket ist offen und schlägt die Festlegung vor
  await szenario(page, { ortAufgabe: false });
  const p2 = await page.evaluate(() => arbeitspakete().find((p) => p.fid === "mt-ms"));
  expect(p2.status).toBe("offen");
  expect(p2.verknuepft).toBeFalsy();
});

test("Fertige Arbeitsergebnisse: Analyse mit gekennzeichneten Aussagen und Maßnahmenplan; Entscheidungsvorlage ohne erfundene Zahlen; Kopieren", async ({ page }) => {
  await szenario(page);
  const P = await page.evaluate(() => arbeitspakete());
  const a = P.find((p) => p.metric === "reg_week").ergebnis;
  expect(a.art).toBe("analyse");
  for (const k of ["[Fakt]", "[Schlussfolgerung aus den Daten]", "[Prognose]", "[Annahme]", "Maßnahmenplan:", "Fehlende Informationen:", "kein Ursachenbeweis"]) expect(a.text).toContain(k);
  const v = P.find((p) => p.id === "ap-dec-ts-preis").ergebnis;
  expect(v.art).toBe("vorlage");
  expect(v.text).toMatch(/Frist: .* \(noch 4 Tagen\)/);
  expect(v.text).toMatch(/die AI erfindet keine Zahlen/);
  expect(v.text).not.toMatch(/\d+ ?€/);
  await page.evaluate(() => arbeitSheet());
  const d = page.locator('#apListe details.ap[data-id="' + P[0].id + '"]');
  await d.locator("summary").click();
  await expect(d.locator('[data-ap="ergebnis"] textarea')).toBeVisible();
  await expect(d.locator('[data-ap="prio"]')).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  await d.locator('[data-a="apKopie"]').click();
  await expect(page.locator("#toast")).toContainText(/Kopiert|Markiert/);
});

test("Entlastung: erkannt, vorgeschlagen, vorbereitet, erledigt, Routine, Eingriffe und Wirkung getrennt; Wiederholungen zählen einmal", async ({ page }) => {
  await szenario(page);
  const E = await page.evaluate(() => {
    const E0 = entlastungGeschaeft(S, 7, Date.now(), null); // Routine der App beim Start zählt schon mit
    const at = Date.now() - 3600e3;
    ACTIONS.push(
      { at, name: "kat.fristen", by: "auto", ok: true, detail: "3 Fristen" },
      { at: at + 1, name: "kat.fristen", by: "auto", ok: true, detail: "3 Fristen" }, // Wiederholung am selben Tag
      { at, name: "kat.wissen", by: "auto", ok: true, detail: "Ort" },
      { at, name: "sync", by: "auto", ok: true, detail: "" },
      { at, name: "lauf.run", by: "auto", ok: true, detail: "" },
      { at, name: "paket.uebernehmen", by: "gruender", ok: true, detail: "" },
      { at, name: "chat.drafts", by: "auto", ok: true, detail: "2" },
      { at, name: "kat.entwuerfe", by: "auto", ok: false, detail: "abgelehnt" },
    );
    const E1 = entlastungGeschaeft(S, 7, Date.now(), { tage7: { selbstErledigt: 2, routineErledigt: 5, test: { probe: 3 } } });
    E1.d = Object.fromEntries(Object.keys(E1.Z).map((k) => [k, E1.Z[k] - E0.Z[k]]));
    E1.dmin = E1.min - E0.min;
    return E1;
  });
  expect(E.d.erledigt).toBe(4); // kat.fristen (einmal) + kat.wissen + 2 vom Agenten
  expect(E.d.technisch).toBe(7); // sync + lauf.run + 5 Agent-Routine
  expect(E.d.tests).toBe(3);
  expect(E.d.eingriffe).toBe(1);
  expect(E.Z.erkannt).toBeGreaterThan(0);
  expect(E.Z.vorgeschlagen).toBeGreaterThan(0);
  expect(E.Z.vorbereitet).toBeGreaterThan(E.Z.vorgeschlagen - 1);
  expect(E.Z.wirkung).toBe(0);
  expect(E.dmin).toBe(3 + 4 + 2 * 5); // Zeit nur aus „erledigt“
  await page.evaluate(() => arbeitSheet());
  await expect(page.locator('#apEntlastung [data-entl-g="erledigt"] .zahl')).toHaveText(String(E.Z.erledigt - 2)); // ohne Agent-Daten
  await expect(page.locator("#apEntlastung")).toContainText("Vorbereitet heißt nicht erledigt");
});

test("Lokaler Chat: „Warum sinken die Anmeldungen?“ liefert Erklärungen mit Belegen, Kennzeichnung und fehlenden Informationen", async ({ page }) => {
  await szenario(page);
  const a = await page.evaluate(async () => {
    await chatSend("Warum sinken die Anmeldungen?");
    const m = S.chatMsgs.filter((x) => x.role === "assistant").pop();
    return m.blocks;
  });
  const txt = a.map((b) => b.k + ": " + b.t).join("\n");
  expect(txt).toMatch(/h: Mögliche Ursachen: Neue Registrierungen pro Woche/);
  expect(txt).toMatch(/annahme: Kein klares nächstes Meetup.*durch Daten gestützt/);
  expect(txt).toMatch(/annahme: Prognose: /);
  expect(txt).toMatch(/hinweis: Schlussfolgerung aus den Daten: Kritisch/);
  expect(txt).toMatch(/Für ein sichereres Urteil fehlt/);
  expect(txt).toMatch(/Zusammenhang heißt nicht Ursache/);
  // Speicherformat unverändert: nur bekannte Blockarten
  expect(a.every((b) => ["h", "fakt", "test", "annahme", "empfehlung", "hinweis", "ki"].includes(b.k))).toBe(true);
});
