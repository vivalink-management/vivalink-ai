// 2.54: Kein irreführender Exit-Code mehr. Anlass: Ein lokaler Volllauf wurde als „EXIT 0“ gelesen, weil der Exit-Code
// von „tail“ statt von Playwright ausgegeben wurde. In GitHub Actions gilt dasselbe: Ohne „shell: bash“ läuft ein
// Schritt mit „bash -e“ OHNE pipefail – „befehl | tee datei“ ist dann grün, auch wenn der Befehl scheitert. Betroffen
// waren die Isolationsprüfung des KI-Korrekturablaufs, der DNS-Vergleich und die Leistungsmessung (in 2.54 behoben).
// Diese Prüfung verlangt für jeden Schritt, der eine Ausgabe in tee/tail/head weiterleitet, „set -o pipefail“ oder
// „shell: bash“ (dort setzt GitHub -eo pipefail). Ausgenommen: Werte-Auszüge wie „grep … | head -1“ in einer Zuweisung.
import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";

const dir = ".github/workflows";
export function riskanteSchritte(text) {
  const R = [];
  const zeilen = text.split("\n");
  for (let i = 0; i < zeilen.length; i++) {
    const m = /^(\s*)(?:-\s+)?run:\s*\|?\s*(.*)$/.exec(zeilen[i]);
    if (!m) continue;
    const einr = m[1].length;
    const block = [m[2]];
    let j = i + 1;
    for (; j < zeilen.length; j++) {
      const z = zeilen[j];
      if (z.trim() && z.search(/\S/) <= einr) break;
      block.push(z);
    }
    // Schritt-Kopf: Zeilen zwischen dem letzten „- name“ davor und dem run-Block (shell:)
    let k = i;
    while (k > 0 && !/^\s*-\s/.test(zeilen[k])) k--;
    const kopf = zeilen.slice(k, i + 1).join("\n") + "\n" + zeilen.slice(i + 1, j).filter((z) => /^\s*shell:/.test(z)).join("\n");
    const b = block.join("\n");
    const leitet = b.split("\n").some((z) => /\|\s*(tee|tail)\b/.test(z) || (/\|\s*head\b/.test(z) && !/=\$\(/.test(z)));
    if (leitet && !/set -[a-z]*o pipefail|set -o pipefail/.test(b) && !/shell:\s*bash\b/.test(kopf)) R.push({ zeile: i + 1, auszug: b.trim().slice(0, 120) });
    i = j - 1;
  }
  return R;
}

test("2.54 Abläufe: jede Weiterleitung in tee/tail/head behält den Exit-Code (pipefail)", () => {
  const F = [];
  for (const f of readdirSync(dir).filter((x) => /\.ya?ml$/.test(x))) for (const r of riskanteSchritte(readFileSync(dir + "/" + f, "utf8"))) F.push(f + ":" + r.zeile + " " + r.auszug);
  expect(F).toEqual([]);
});

test("2.54 Prüfregel erkennt den Fehler und akzeptiert die Korrekturen", () => {
  expect(riskanteSchritte("    steps:\n      - name: a\n        run: |\n          node x.mjs | tee y.txt\n").length).toBe(1);
  expect(riskanteSchritte("      - name: a\n        run: |\n          set -o pipefail\n          node x.mjs | tee y.txt\n").length).toBe(0);
  expect(riskanteSchritte("      - name: a\n        shell: bash\n        run: node x.mjs | tail -5\n").length).toBe(0);
  expect(riskanteSchritte("      - name: a\n        run: |\n          URL=$(grep -o x f | head -1)\n").length).toBe(0);
});

test("2.54 package.json: Testbefehle ohne Weiterleitung (Exit-Code kommt von Playwright)", () => {
  const p = JSON.parse(readFileSync("package.json", "utf8"));
  for (const [k, v] of Object.entries(p.scripts || {})) expect(/\|(?!\|)/.test(v), k).toBe(false);
});
