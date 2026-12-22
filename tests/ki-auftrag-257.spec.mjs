// 2.57: Entwicklungsauftrag trägt die ursprüngliche Fehlerkennung (Praxisprüfung 22.12.2026). Die Analyse findet damit die
// Stelle, an der der Fehler gemeldet wird; die Auftragskennung bleibt für die Rückmeldung an die App erhalten. Nur Node.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { auftragPruefen, auftragStoerung } from "../scripts/ki-auftrag.mjs";
import { analysieren, stoerungLesen } from "../scripts/ki-analyse.mjs";

const basis = { art: "fehlerbehebung", kennung: "vp_rep_err_lauf_fehler_1abc", titel: "Wiederholt erfolglose Reparatur: Fehler „lauf.fehler“", komponente: "App", anforderung: "Ursache der wiederkehrenden Störung beheben, sodass keine Reparatur mehr nötig ist", bisher: "2 Reparaturverfahren ohne Wirkung", abnahmekriterien: ["Regressionstest scheitert ohne Änderung fachlich", "Test besteht mit Änderung", "nur App-Code"], herkunft: "app" };

test("Auftrag mit Fehlerkennung: Analyse über die Meldestelle; Kennung bleibt; ohne Feld wie bisher; ungültige Kennung abgelehnt", () => {
  const mit = auftragPruefen(JSON.stringify({ ...basis, fehlerkennung: "err:lauf.fehler" }));
  expect(mit.ok, mit.grund).toBe(true);
  const st = auftragStoerung(mit.auftrag, "77");
  expect(st).toMatchObject({ fehlerkennung: "err:lauf.fehler", kennung: basis.kennung });
  expect(stoerungLesen(st).stoerung).toMatchObject({ fehlerkennung: "err:lauf.fehler", kennung: basis.kennung });
  const a = analysieren(new URL("..", import.meta.url).pathname, st);
  expect(a.kandidaten[0].gruende[0]).toBe("Fehlerkennung „lauf.fehler“ wird hier gemeldet");
  expect(readFileSync(new URL("../" + a.kandidaten[0].datei, import.meta.url), "utf8")).toContain('"lauf.fehler"');
  // älterer Auftrag ohne Feld: unverändert gültig, Fehlerkennung = Auftragskennung
  const ohne = auftragPruefen(JSON.stringify(basis));
  expect(ohne.ok).toBe(true);
  expect(auftragStoerung(ohne.auftrag, "1")).toMatchObject({ fehlerkennung: basis.kennung, kennung: basis.kennung });
  for (const fk of ["a b", "x".repeat(81), "<script>", "err:ok;rm"]) expect(auftragPruefen(JSON.stringify({ ...basis, fehlerkennung: fk })).ok, fk).toBe(false);
});

test("Rückmeldung des Laufergebnisses verwendet die Auftragskennung, nicht die Fehlerkennung", () => {
  const ab = readFileSync(new URL("../scripts/ki-korrektur-ablauf.mjs", import.meta.url), "utf8");
  expect(ab).toMatch(/kennung: bericht\.stoerung && \/\^auftrag-\/\.test\(String\(bericht\.stoerung\.id \|\| ""\)\) \? String\(bericht\.stoerung\.kennung \|\| bericht\.stoerung\.fehlerkennung \|\| ""\)/);
  // stoerungLesen übernimmt nur eine technisch gültige Kennung
  expect(stoerungLesen({ id: "auftrag-x-1", fehlerkennung: "err:a.b", kennung: "x y" }).stoerung.kennung).toBeUndefined();
});
