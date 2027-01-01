// ab 2.65: Nachvollziehbare Messung der Folgeänderungsprüfung (scripts/ki-folgen.mjs) – ohne KI, ohne Übungsdateien.
// Erzeugt an einer Arbeitskopie künstliche, typische Fehler eines KI-Vorschlags an echten Funktionen der App und des
// Agenten und zählt, wie viele davon die zeilenbasierte Prüfung (bis 2.64) und die ganzheitliche Prüfung (ab 2.65) finden:
//   umbenennen  – Definition umbenannt, Aufrufer anderswo unverändert
//   parameter   – zusätzlicher Pflichtparameter vorn, Aufrufer unverändert (gezählt: Hinweis oder Blockade)
//   export      – „export“ entfernt, ein anderes Modul importiert den Namen (Maßstab: Node lädt das Modul nicht mehr)
// Aufruf: node scripts/ki-folgen-messung.mjs <arbeitskopie> [anzahl je Art]   (die Arbeitskopie wird zurückgesetzt)
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { folgeaenderungenGanz, folgeaenderungenZeilen, definitionenIn, importeIn, aufrufeIn } from "./ki-folgen.mjs";

export function messen(W, { je = 25 } = {}) {
  const g = (...a) => execFileSync("git", a, { cwd: W, encoding: "utf8", maxBuffer: 1e8 });
  const dateien = ["js", "server"].flatMap((d) => readdirSync(join(W, d)).filter((f) => /\.m?js$/.test(f)).map((f) => d + "/" + f));
  const text = Object.fromEntries(dateien.map((f) => [f, readFileSync(join(W, f), "utf8")]));
  // Kandidaten: oberste Funktionen mit Aufrufern in anderen Dateien bzw. Importeuren (fest sortiert, keine Zufallsauswahl)
  const K = { umbenennen: [], parameter: [], export: [] };
  for (const f of dateien) {
    for (const [name, d] of definitionenIn(text[f])) {
      if (d.art !== "funktion" || !d.oben || name.length < 4) continue;
      const modul = (x) => x.endsWith(".mjs") || x.startsWith("server/");
      const fremd = dateien.filter((x) => x !== f && (modul(f) ? importeIn(text[x]).some((i) => i.name === name && i.quelle.endsWith(f.split("/").pop())) : !modul(x) && aufrufeIn(text[x], name).length));
      if (!fremd.length) continue;
      K.umbenennen.push({ f, name, d });
      K.parameter.push({ f, name, d });
      if (modul(f) && new RegExp("(^|\\n)export\\s+(async\\s+)?function\\s+" + name + "\\b").test(text[f])) K.export.push({ f, name, d });
    }
  }
  const E = {};
  for (const art of Object.keys(K)) {
    const L = K[art].sort((a, b) => (a.f + a.name).localeCompare(b.f + b.name));
    const schritt = Math.max(1, Math.floor(L.length / je));
    const auswahl = L.filter((_, i) => i % schritt === 0).slice(0, je);
    const r = { faelle: 0, zeilen: 0, ganz: 0, nurGanz: 0, belegt: 0 };
    for (const k of auswahl) {
      const Z = text[k.f].split("\n");
      const i = k.d.zeile - 1;
      let neu = Z[i];
      if (art === "umbenennen") neu = neu.replace(new RegExp("\\b" + k.name + "\\b"), k.name + "Neu");
      if (art === "parameter") neu = neu.replace(new RegExp("(\\b" + k.name + "\\b[^(]*\\()(\\s*\\)?)"), (m0, a, b) => a + (b.trim() === ")" ? "zusatzPflicht)" : "zusatzPflicht, " + b));
      if (art === "export") neu = neu.replace(/^export\s+/, "");
      if (neu === Z[i]) continue;
      Z[i] = neu;
      writeFileSync(join(W, k.f), Z.join("\n"));
      const diff = g("diff", "-U1", "--", k.f);
      g("checkout", "-q", "--", k.f);
      if (!diff.trim()) continue;
      r.faelle++;
      const zl = folgeaenderungenZeilen(W, diff);
      const gz = folgeaenderungenGanz(W, diff);
      const fund = (x) => (art === "parameter" ? x.hinweise.length > 0 || !x.ok : !x.ok);
      if (fund(zl)) r.zeilen++;
      if (fund(gz)) r.ganz++;
      if (fund(gz) && !fund(zl)) r.nurGanz++;
      // Gegenbeweis für „export“: lädt ein importierendes Modul wirklich nicht mehr?
      if (art === "export") {
        writeFileSync(join(W, k.f), Z.join("\n"));
        const imp = dateien.find((x) => x !== k.f && importeIn(text[x]).some((m) => m.name === k.name && m.quelle.endsWith(k.f.split("/").pop())));
        try {
          execFileSync("node", ["--input-type=module", "-e", "import('./" + imp + "').then(()=>process.exit(0),e=>{process.exit(/does not provide an export/.test(e.message)?3:0)})"], { cwd: W, stdio: "pipe", timeout: 20000 });
        } catch (e) {
          if (e.status === 3) r.belegt++;
        }
        g("checkout", "-q", "--", k.f);
      }
    }
    E[art] = r;
  }
  return E;
}

if (process.argv[1] && process.argv[1].endsWith("ki-folgen-messung.mjs")) {
  const W = process.argv[2];
  if (!W) throw new Error("Arbeitskopie angeben");
  console.log(JSON.stringify(messen(W, { je: Number(process.argv[3]) || 25 }), null, 1));
}
