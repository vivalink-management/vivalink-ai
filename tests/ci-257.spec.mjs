// 2.57: Browser-Einrichtung in GitHub Actions robuster (Lauf 50932441011 vom 22.12.2026 hing 20 Minuten bei Paket-Downloads,
// keine Tests liefen). Prüft den tatsächlichen Schritt: Zeitgrenze je Versuch, zweiter Versuch, eindeutige Meldung
// „Infrastruktur“, Testschritt unverändert verbindlich. Das Skript des Schritts wird mit Attrappen für npx/sudo/timeout
// wirklich ausgeführt (nichts wird installiert). Nur Node.
import { test, expect } from "@playwright/test";
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const wf = readFileSync(new URL("../.github/workflows/tests.yml", import.meta.url), "utf8");
const schritte = wf.split(/\n      - /).slice(1);
const schritt = (name) => schritte.find((s) => s.startsWith("name: " + name)) || "";
const skript = (s) => {
  const i = s.indexOf("run: |\n");
  return s
    .slice(i + 7)
    .split("\n")
    .filter((z) => z.startsWith("          ") || !z.trim())
    .map((z) => z.slice(10))
    .join("\n");
};

function ausfuehren(fehlDeps, fehlBrowser = 0) {
  const d = mkdtempSync(join(tmpdir(), "ci257-"));
  try {
    const zaehler = join(d, "zaehler");
    writeFileSync(zaehler, "0");
    const stub = (n, inhalt) => {
      writeFileSync(join(d, n), "#!/bin/bash\n" + inhalt + "\n");
      chmodSync(join(d, n), 0o755);
    };
    stub("sudo", 'cat >/dev/null 2>&1 <&0 & exit 0'); // nichts am System ändern
    stub("timeout", 'shift; exec "$@"');
    stub(
      "npx",
      'echo "npx $*" >> "' + join(d, "log") + '"\n' +
        'if [ "$2" = "install-deps" ]; then n=$(cat "' + zaehler + '"); n=$((n+1)); echo $n > "' + zaehler + '"; [ $n -le ' + fehlDeps + ' ] && exit 124; exit 0; fi\n' +
        'if [ "$2" = "install" ]; then [ ' + fehlBrowser + ' -gt 0 ] && exit 1; exit 0; fi\nexit 0',
    );
    stub("apt-get", "exit 0");
    const r = spawnSync("bash", ["-e", "-o", "pipefail", "-c", skript(schritt("Browser installieren"))], { env: { PATH: d + ":/usr/bin:/bin" }, encoding: "utf8" });
    const log = readFileSync(join(d, "log"), "utf8");
    return { code: r.status, aus: r.stdout + r.stderr, log };
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

test("2.57 Browser-Einrichtung: Systempakete und Browser getrennt, harte Zeitgrenze je Versuch, höchstens 2 Paketversuche, Schrittgrenze bleibt 20 Min.", () => {
  const s = schritt("Browser installieren");
  expect(s).toContain("timeout-minutes: 20");
  expect(s).toContain("id: browser");
  expect(s).toMatch(/timeout 7m npx playwright install-deps chromium webkit/);
  expect(s).toMatch(/timeout 5m npx playwright install chromium webkit/);
  expect(s).not.toMatch(/continue-on-error/);
  // 2 × 7 + 5 Minuten passen in die Schrittgrenze von 20 Minuten
  expect(2 * 7 + 5).toBeLessThanOrEqual(20);
});

test("2.57 Browser-Einrichtung wirklich ausgeführt (Attrappen): Erfolg, Erfolg im 2. Versuch, Infrastrukturfehler eindeutig gemeldet", () => {
  const ok = ausfuehren(0);
  expect(ok.code).toBe(0);
  expect(ok.log.match(/install-deps/g).length).toBe(1);
  const zweiter = ausfuehren(1);
  expect(zweiter.code).toBe(0);
  expect(zweiter.aus).toMatch(/::warning title=Infrastruktur::Versuch 1/);
  expect(zweiter.log.match(/install-deps/g).length).toBe(2);
  const nie = ausfuehren(5);
  expect(nie.code).not.toBe(0);
  expect(nie.aus).toMatch(/::error title=Infrastruktur::.*kein Programmfehler, Tests nicht gelaufen/);
  expect(nie.log.match(/install-deps/g).length).toBe(2);
  expect(nie.log).not.toMatch(/npx playwright install chromium/);
  const browser = ausfuehren(0, 1);
  expect(browser.code).not.toBe(0);
  expect(browser.aus).toMatch(/::error title=Infrastruktur::Browser-Download/);
});

test("2.57 Testschritt unverändert verbindlich; Fehlerart-Einordnung nur bei Fehlschlag und ohne Einfluss auf das Ergebnis", () => {
  const t = schritt("Tests (Desktop");
  expect(t).toContain("id: tests");
  expect(t).toMatch(/run: npx playwright test\n/);
  expect(t).not.toMatch(/continue-on-error|\|\| true/);
  const f = schritt("Fehlerart einordnen");
  expect(f).toMatch(/if: failure\(\) \|\| cancelled\(\)/);
  expect(f).toContain("steps.tests.outcome");
  expect(f).toContain("steps.browser.outcome");
  expect(f).not.toMatch(/exit 0|continue-on-error/);
  // Einordnung: Tests liefen und schlugen fehl → Programm/Test; Einrichtung gescheitert → Infrastruktur
  const lauf = (b, te) => spawnSync("bash", ["-c", skript(f).replace(/>> "\$GITHUB_STEP_SUMMARY"/g, ">/dev/null")], { env: { PATH: "/usr/bin:/bin", BROWSER: b, TESTS: te }, encoding: "utf8" }).stdout;
  expect(lauf("success", "failure")).toMatch(/Fehlerart::Programm oder Test/);
  expect(lauf("failure", "skipped")).toMatch(/Fehlerart::Infrastruktur/);
  expect(lauf("cancelled", "skipped")).toMatch(/Fehlerart::Infrastruktur/);
  expect(lauf("success", "success")).toMatch(/Fehlerart::Einrichtung oder Abbruch/);
});
