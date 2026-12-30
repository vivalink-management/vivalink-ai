// 2.61: Ein gescheiterter Paketversuch muss vollständig beendet sein, bevor der zweite beginnt (Freigabe des Gründers
// vom 30.12.2026). Bis 2.60 beendete `timeout` nur npx; von sudo gestartetes apt-get/dpkg konnte weiterlaufen und die
// Paketsperre halten. Das Skript scripts/ci-systempakete.sh wird mit Attrappen wirklich ausgeführt. Nur Node.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { schrittAusfuehren } from "./ci-attrappen.mjs";

const SKRIPT = "bash scripts/ci-systempakete.sh";
const zeilen = (log) => log.split("\n").filter(Boolean);
const vor = (log, a, b) => zeilen(log).findIndex((z) => a.test(z)) < zeilen(log).findIndex((z, i) => b.test(z) && i > zeilen(log).findIndex((x) => a.test(x)));

test("2.61 Zweiter Versuch erst nach Beenden der Paketprozesse, freier Sperre und Reparatur (dpkg --configure -a)", () => {
  const r = schrittAusfuehren(SKRIPT, { fehlDeps: 1, aptNachVersuch: 3, sperreNachVersuch: 2 });
  expect(r.code, r.aus).toBe(0);
  const L = zeilen(r.log);
  const deps = L.map((z, i) => (/install-deps/.test(z) ? i : -1)).filter((i) => i >= 0);
  expect(deps.length).toBe(2);
  const zwischen = L.slice(deps[0] + 1, deps[1]);
  // apt-get/apt beendet, gewartet bis kein Paketprozess mehr läuft, Sperren frei, Reparatur, Zwischenspeicher geleert
  expect(zwischen).toContain("sudo pkill -TERM -x apt-get");
  expect(zwischen.filter((z) => z === "pgrep").length).toBeGreaterThanOrEqual(4); // 3× belegt + 1× frei
  expect(zwischen.filter((z) => z === "fuser").length).toBe(4); // 2× belegt + 1× frei + Schlussprüfung
  expect(zwischen).toContain("sudo dpkg --configure -a");
  expect(zwischen).toContain("sudo apt-get clean");
  expect(zwischen.indexOf("sudo dpkg --configure -a")).toBeGreaterThan(zwischen.lastIndexOf("fuser"));
  expect(r.aus).toMatch(/Paketverwaltung frei – vorheriger Versuch vollständig beendet/);
  expect(vor(r.log, /sudo dpkg --configure -a/, /install-deps/)).toBe(true);
});

test("2.61 Paketprozesse hängen weiter → hartes Beenden, danach zweiter Versuch", () => {
  const r = schrittAusfuehren("VL_WARTE_PROZESSE=3 " + SKRIPT, { fehlDeps: 1, aptNachVersuch: 4 });
  expect(r.code, r.aus).toBe(0);
  expect(r.aus).toMatch(/werden hart beendet/);
  expect(r.log).toContain("sudo pkill -KILL -x dpkg");
  expect(r.log.match(/install-deps/g).length).toBe(2);
});

test("2.61 Sperre wird nicht frei → kein zweiter Versuch, eindeutige Infrastrukturmeldung, Schritt scheitert", () => {
  const r = schrittAusfuehren(SKRIPT, { fehlDeps: 1, immerBelegt: true });
  expect(r.code).not.toBe(0);
  expect(r.log.match(/install-deps/g).length).toBe(1);
  expect(r.aus).toMatch(/::error title=Infrastruktur::Paketverwaltung nach dem 1\. Versuch weiterhin belegt – kein 2\. Versuch/);
  expect(r.log).not.toMatch(/npx playwright install chromium/);
});

test("2.61 Erfolg im ersten Versuch → kein Aufräumen; nach dem 2. Fehlschlag kein drittes Mal", () => {
  const ok = schrittAusfuehren(SKRIPT);
  expect(ok.code).toBe(0);
  expect(ok.log).not.toMatch(/pkill|fuser|dpkg/);
  const nie = schrittAusfuehren(SKRIPT, { fehlDeps: 9 });
  expect(nie.code).not.toBe(0);
  expect(nie.log.match(/install-deps/g).length).toBe(2);
  expect(nie.log.match(/dpkg --configure/g).length).toBe(1); // nur zwischen den Versuchen
});

test("2.61 Skript: eigene Prozessgruppe, alle Sperrdateien, nie Tests überspringen; Workflow nutzt das Skript", () => {
  const sh = readFileSync(new URL("../scripts/ci-systempakete.sh", import.meta.url), "utf8");
  expect(sh).toMatch(/setsid timeout -k 20s/);
  for (const s of ["/var/lib/dpkg/lock-frontend", "/var/lib/dpkg/lock", "/var/lib/apt/lists/lock", "/var/cache/apt/archives/lock"]) expect(sh).toContain(s);
  expect(sh).toMatch(/kill -TERM -- "-\$pgid"/);
  expect(sh).not.toMatch(/continue-on-error|\|\| true/);
  const wf = readFileSync(new URL("../.github/workflows/tests.yml", import.meta.url), "utf8");
  expect(wf).toContain("bash scripts/ci-systempakete.sh");
  expect(wf).not.toMatch(/for v in 1 2; do\n\s+if timeout 7m/);
});

test("2.61 Echte Prozesse: ein vom ersten Versuch hinterlassener Enkelprozess (wie apt-get) wird vor dem zweiten beendet", () => {
  const r = schrittAusfuehren(SKRIPT, { fehlDeps: 1, echteProzesse: true });
  expect(r.code, r.aus).toBe(0);
  expect(r.log.match(/install-deps/g).length).toBe(2);
  expect(r.enkelLebt).toBe(false);
});
