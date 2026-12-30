// Gemeinsame Attrappen für die Prüfung des Schritts „Browser installieren“ (tests/ci-257, tests/ci-261). Das Skript wird
// wirklich mit bash ausgeführt; npx, sudo, timeout, pgrep, fuser, pkill sind Attrappen – nichts wird installiert und
// keine Systemdatei verändert (sudo führt nur die Attrappen fuser/pkill aus, alles andere wird nur protokolliert).
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;

/**
 * @param {string} skript Inhalt des run-Blocks
 * @param {object} o fehlDeps: so viele install-deps-Versuche scheitern; fehlBrowser: Browser-Download scheitert;
 *   aptNachVersuch: so oft meldet pgrep nach einem gescheiterten Versuch noch laufende Paketprozesse;
 *   sperreNachVersuch: so oft meldet fuser die Sperre belegt; immerBelegt: Sperre wird nie frei;
 *   echteProzesse: echtes setsid/timeout/sleep; der erste install-deps-Versuch hinterlässt einen echten Enkelprozess
 *   (wie apt-get unter npx), dessen PID in „enkel“ steht – Rückgabe enkelLebt
 */
export function schrittAusfuehren(skript, { fehlDeps = 0, fehlBrowser = 0, aptNachVersuch = 0, sperreNachVersuch = 0, immerBelegt = false, echteProzesse = false } = {}) {
  const d = mkdtempSync(join(tmpdir(), "ci-attr-"));
  try {
    const log = join(d, "log");
    writeFileSync(log, "");
    for (const n of ["z-deps", "z-pgrep", "z-fuser"]) writeFileSync(join(d, n), "0");
    const stub = (n, inhalt) => {
      writeFileSync(join(d, n), "#!/bin/bash\n" + inhalt + "\n");
      chmodSync(join(d, n), 0o755);
    };
    const zaehle = (n) => 'n=$(cat "' + join(d, n) + '"); n=$((n+1)); echo $n > "' + join(d, n) + '"';
    stub("sudo", 'echo "sudo $*" >> "' + log + '"\ncase "$1" in fuser|pkill) exec "$@";; tee) cat >/dev/null;; esac\nexit 0');
    if (!echteProzesse) {
      stub("setsid", 'exec "$@"');
      // timeout [-k X] GRENZE befehl…
      stub("timeout", '[ "$1" = "-k" ] && shift 2; shift; exec "$@"');
    }
    const enkel = join(d, "enkel");
    stub(
      "npx",
      'echo "npx $*" >> "' + log + '"\n' +
        'if [ "$2" = "install-deps" ]; then ' + zaehle("z-deps") + '; ' + (echteProzesse ? '[ $n = 1 ] && { /bin/sleep 300 </dev/null >/dev/null 2>&1 & echo $! > "' + enkel + '"; }; ' : "") + '[ $n -le ' + fehlDeps + ' ] && exit 124; exit 0; fi\n' +
        'if [ "$2" = "install" ]; then [ ' + fehlBrowser + ' -gt 0 ] && exit 1; exit 0; fi\nexit 0',
    );
    stub("pgrep", 'echo "pgrep" >> "' + log + '"\n' + zaehle("z-pgrep") + '; [ $n -le ' + aptNachVersuch + ' ] && exit 0; exit 1');
    stub("fuser", 'echo "fuser" >> "' + log + '"\n' + (immerBelegt ? "exit 0" : zaehle("z-fuser") + '; [ $n -le ' + sperreNachVersuch + ' ] && exit 0; exit 1'));
    stub("pkill", 'echo "pkill $*" >> "' + log + '"; exit 0');
    if (!echteProzesse) stub("sleep", "exit 0"); // Wartezeiten nicht wirklich abwarten
    stub("apt-get", "exit 0");
    const r = spawnSync("bash", ["-e", "-o", "pipefail", "-c", skript], { cwd: root, env: { PATH: d + ":/usr/bin:/bin" }, encoding: "utf8", timeout: 60_000 });
    let enkelLebt = null;
    if (existsSync(enkel)) {
      const pid = Number(readFileSync(enkel, "utf8"));
      // „lebt“ = läuft noch; ein beendeter, nur noch nicht abgeholter Prozess (Zustand Z) zählt als beendet
      let zustand = "";
      try {
        zustand = readFileSync("/proc/" + pid + "/stat", "utf8").replace(/^.*\) /, "").slice(0, 1);
      } catch {}
      enkelLebt = !!zustand && zustand !== "Z" && zustand !== "X";
      if (enkelLebt) try { process.kill(pid, "SIGKILL"); } catch {} // aufräumen, falls der Test scheitert
    }
    return { code: r.status, aus: r.stdout + r.stderr, log: existsSync(log) ? readFileSync(log, "utf8") : "", enkelLebt };
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}
