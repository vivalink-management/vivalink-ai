// 2.49: schnellere Prüfabläufe ohne Abstriche – Doppelläufe vermieden, Schnellprüfung NUR für reine Markdown-Änderungen,
// Sicherheits-, Syntax-, Bereitstellungs- und Node-Tests laufen immer; Nachtlauf und manueller Start immer vollständig.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const wf = readFileSync(new URL("../.github/workflows/tests.yml", import.meta.url), "utf8");
const schritte = wf.split(/\n      - /).slice(1);
const schritt = (name) => schritte.find((s) => s.includes(name)) || "";

test("2.49 Auslöser: push nur auf main (kein Doppellauf mit pull_request), Pull Requests, Nachtlauf und manueller Start bleiben", () => {
  expect(wf).toMatch(/\n  push:\n(?:\s+#.*\n)*\s+branches: \[main\]\n  pull_request:\n/);
  expect(wf).toMatch(/\n  workflow_dispatch:\n/);
  expect(wf).toMatch(/cron: "17 2 \* \* \*"/);
  expect(wf).toMatch(/^permissions:\n  contents: read$/m);
});

test("2.49 Schnellprüfung: Sicherheits-, Syntax- und Bereitstellungsprüfung immer; Browser-Schritte nur bei Code; Node-Tests bei reiner Doku", () => {
  for (const n of ["npm run check:sensitive", "npm run check:syntax", "npm run check:deploy", "npm ci"]) expect(schritt(n), n).not.toMatch(/\n\s+if:/);
  for (const n of ["Browser installieren", "Echten Cloudflare Worker", "Verwaltungs-Testumgebung", "Tests (Desktop, iPhone, iPad", "Browser-Zwischenspeicher"]) expect(schritt(n), n).toMatch(/if: steps\.umfang\.outputs\.nurDoku != 'true'/);
  expect(schritt("Nur Dokumentation – Node-Tests")).toMatch(/if: steps\.umfang\.outputs\.nurDoku == 'true'\n\s+run: npx playwright test --project=node/);
  // volle Suite ohne Einschränkung, keine Wiederholungen, kein Überspringen
  expect(schritt("Tests (Desktop, iPhone, iPad")).toMatch(/run: npx playwright test\n/);
  expect(wf).not.toMatch(/--retries|--grep-invert|--last-failed/);
  // einzig die reine Berichts-Leistungsmessung darf scheitern, ohne das Prüfergebnis zu ändern
  expect(schritte.filter((x) => /continue-on-error: true/.test(x)).map((x) => x.split("\n")[0])).toEqual(["name: Leistungsmessung (Vergleich mit main, Chromium und WebKit; nur Bericht)"]);
});

test("2.49 Änderungsumfang: nur Markdown-Dateien gelten als Doku; alles andere, unbekannte Basis, Nachtlauf und manueller Start → vollständig", () => {
  const s = schritt("name: Änderungsumfang");
  const skript = s.slice(s.indexOf("run: |") + 7).split("\n").map((z) => z.replace(/^ {10}/, "")).join("\n");
  const pruefe = (ereignis, dateien) => {
    const fake = 'git() { if [ "$1" = cat-file ]; then [ "$BASIS" != unbekannt ]; return; fi; printf "%s" "$DATEIEN"; }\n';
    const out = execFileSync("bash", ["-c", fake + skript.replace(/>> "\$GITHUB_OUTPUT"/, "").replace(/echo "### [^\n]*\n/, "")], { env: { ...process.env, EREIGNIS: ereignis, BASIS: dateien === null ? "unbekannt" : "abc", DATEIEN: dateien || "", GITHUB_STEP_SUMMARY: "/dev/null" }, encoding: "utf8" });
    return out.trim();
  };
  expect(pruefe("pull_request", "docs/ENTWICKLUNGSSTAND.md\nCHANGELOG.md")).toBe("nurDoku=true");
  expect(pruefe("pull_request", "docs/webseite/a.md")).toBe("nurDoku=true");
  expect(pruefe("pull_request", "docs/a.md\njs/app.js")).toBe("nurDoku=false");
  expect(pruefe("push", "docs/github/main-schutz.json")).toBe("nurDoku=false");
  expect(pruefe("pull_request", "tests/a.spec.mjs")).toBe("nurDoku=false");
  expect(pruefe("pull_request", ".github/workflows/a.md")).toBe("nurDoku=false");
  expect(pruefe("pull_request", "")).toBe("nurDoku=false");
  expect(pruefe("pull_request", null)).toBe("nurDoku=false");
  expect(pruefe("schedule", "docs/a.md")).toBe("nurDoku=false");
  expect(pruefe("workflow_dispatch", "docs/a.md")).toBe("nurDoku=false");
});

test("2.49 Schnelltest lokal vorhanden; vollständige lokale Prüfung unverändert", () => {
  const p = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  expect(p.scripts["test:local"]).toBe("npm run check:sensitive && npm run check:syntax && npm run check:deploy && playwright test --project=node --project=chromium-desktop --project=chromium-iphone --project=chromium-ipad");
  expect(p.scripts["test:schnell"]).toMatch(/^npm run check:sensitive && npm run check:syntax && playwright test --project=node --project=chromium-iphone/);
});
