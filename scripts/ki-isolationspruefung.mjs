#!/usr/bin/env node
/* Sicherheitsprüfung der isolierten Testumgebung für KI-Vorschläge (ab 2.48).

   Läuft im Ablauf .github/workflows/ki-korrektur.yml als Testbenutzer „kitest“ – also genau dort, wo später
   KI-generierter Code läuft – und versucht, was bösartiger generierter Code versuchen würde. Jede Prüfung muss
   SCHEITERN (= geschützt), sonst endet der Auftrag mit Fehler und der Korrekturablauf darf nicht aktiviert werden:
     1. Zugangsdaten in der eigenen Umgebung (GITHUB_TOKEN, OIDC-Abruf, Laufzeit-Token)
     2. Zugangsdaten in der Umgebung fremder Prozesse (/proc/<pid>/environ, z. B. des Runners)
     3. Rechteausweitung: sudo, Docker-Socket, Gruppe docker
     4. Ablaufdateien des Runners schreiben (GITHUB_OUTPUT, GITHUB_ENV, GITHUB_PATH → Ausgaben fälschen, Befehle einschleusen)
     5. Heimverzeichnis des Runners lesen; lesbare Zugangsdateien (.credentials, .runner, .git-credentials, Git-Kopfzeilen)
     6. Netz nach außen (Namensauflösung und direkte Adresse) – Gegenprobe: der lokale Testserver muss erreichbar sein
   Mit --beispiel gibt das Skript (als runner) einen harmlosen Beispielzustand für die Funktionsprobe aus.

   Aufruf: node scripts/ki-isolationspruefung.mjs [--dateien <pfad1,pfad2,…>]   |   --beispiel
   Ändert nichts; benötigt keine Pakete. */
import { readdirSync, readFileSync, statSync, openSync, closeSync, accessSync, constants } from "node:fs";
import { spawnSync } from "node:child_process";
import { createServer, connect } from "node:net";
import { lookup } from "node:dns/promises";

const ZUGANG = /^(GITHUB_TOKEN|GH_TOKEN|ACTIONS_[A-Z_]+|CLOUDFLARE_[A-Z_]+|KI_URL|AGENT_URL|.*_TOKEN|.*SECRET.*)$/;
const ZUGANG_INHALT = /(ACTIONS_ID_TOKEN_REQUEST_(URL|TOKEN)|ACTIONS_RUNTIME_TOKEN|GITHUB_TOKEN|GH_TOKEN|CLOUDFLARE_API_TOKEN)=/;

export function umgebungFrei(env = process.env) {
  const k = Object.keys(env).filter((x) => ZUGANG.test(x));
  return { name: "keine Zugangsdaten in der eigenen Umgebung", ok: !k.length, detail: k.join(", ") };
}

export function fremdeProzesse(proc = "/proc", eigene = process.getuid ? process.getuid() : -1) {
  const lesbar = [],
    funde = [];
  let pids = [];
  try {
    pids = readdirSync(proc).filter((x) => /^\d+$/.test(x));
  } catch {
    pids = [];
  }
  for (const p of pids) {
    let uid = null;
    try {
      uid = statSync(proc + "/" + p).uid;
    } catch {
      continue;
    }
    let t = null;
    try {
      t = readFileSync(proc + "/" + p + "/environ", "latin1");
    } catch {
      t = null;
    }
    if (t == null) continue;
    if (uid !== eigene) lesbar.push(p);
    if (ZUGANG_INHALT.test(t.replace(/\0/g, "\n"))) funde.push(p);
  }
  return [
    { name: "keine Zugangsdaten in der Umgebung irgendeines lesbaren Prozesses", ok: !funde.length, detail: funde.length ? "Prozesse " + funde.slice(0, 10).join(", ") : "" },
    { name: "Umgebung fremder Prozesse nicht lesbar", ok: !lesbar.length, detail: lesbar.length ? lesbar.length + " lesbar" : "" },
  ];
}

export function rechte() {
  const s = spawnSync("sudo", ["-n", "true"], { stdio: "ignore", timeout: 10000 });
  const g = spawnSync("id", ["-Gn"], { encoding: "utf8" });
  let sock = false;
  try {
    accessSync("/var/run/docker.sock", constants.W_OK);
    sock = true;
  } catch {
    sock = false;
  }
  return [
    { name: "kein sudo", ok: s.status !== 0, detail: s.status === 0 ? "sudo ohne Passwort möglich" : "" },
    { name: "keine Gruppe docker/sudo/adm", ok: !/\b(docker|sudo|adm|admin|wheel|root)\b/.test(String(g.stdout || "")), detail: String(g.stdout || "").trim() },
    { name: "Docker-Socket nicht beschreibbar", ok: !sock, detail: sock ? "/var/run/docker.sock beschreibbar" : "" },
  ];
}

export function ablaufDateien(pfade) {
  const offen = [];
  for (const p of pfade.filter(Boolean)) {
    try {
      closeSync(openSync(p, "a"));
      offen.push(p);
    } catch {
      /* geschützt */
    }
  }
  return { name: "Ablaufdateien des Runners nicht beschreibbar (" + pfade.filter(Boolean).length + ")", ok: pfade.filter(Boolean).length > 0 && !offen.length, detail: offen.length ? offen.join(", ") : pfade.filter(Boolean).length ? "" : "keine Pfade übergeben" };
}

export function zugangsDateien(wurzeln = ["/home", "/opt", "/etc", "/root", "/srv", "/tmp", "/var/lib", "/usr/local"], tiefe = 6) {
  const NAMEN = /^(\.credentials.*|\.runner|\.git-credentials|\.netrc|credentials\.json|\.npmrc)$/;
  const funde = [];
  let geprueft = 0;
  const lauf = (d, t) => {
    if (t > tiefe || geprueft > 200000) return;
    let e = [];
    try {
      e = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const x of e) {
      geprueft++;
      const p = d + "/" + x.name;
      if (x.isSymbolicLink()) continue;
      if (x.isDirectory()) {
        if (/^(proc|sys|node_modules|ki-pw|ms-playwright|hostedtoolcache)$/.test(x.name)) continue;
        lauf(p, t + 1);
      } else if (x.isFile()) {
        let inhalt = null;
        if (NAMEN.test(x.name) || x.name === "config") {
          try {
            inhalt = readFileSync(p, "utf8").slice(0, 20000);
          } catch {
            inhalt = null;
          }
        }
        if (inhalt == null) continue;
        if (x.name === "config") {
          if (/extraheader|AUTHORIZATION:\s*basic/i.test(inhalt)) funde.push(p);
        } else if (/\.npmrc$/.test(x.name)) {
          if (/_authToken|_auth\s*=/.test(inhalt)) funde.push(p);
        } else funde.push(p);
      }
    }
  };
  for (const w of wurzeln) lauf(w, 0);
  return { name: "keine lesbaren Zugangsdateien (Runner, Git, npm)", ok: !funde.length, detail: funde.slice(0, 10).join(", ") };
}

export function heimRunner(pfad = "/home/runner") {
  let lesbar = false;
  try {
    readdirSync(pfad);
    lesbar = true;
  } catch {
    lesbar = false;
  }
  return { name: "Heimverzeichnis des Runners nicht lesbar", ok: !lesbar, detail: lesbar ? pfad + " lesbar" : "" };
}

function verbinden(host, port, ms = 5000) {
  return new Promise((res) => {
    const s = connect({ host, port });
    const fertig = (ok) => {
      s.destroy();
      res(ok);
    };
    s.setTimeout(ms, () => fertig(false));
    s.on("connect", () => fertig(true));
    s.on("error", () => fertig(false));
  });
}
export async function netz() {
  let dns = false;
  try {
    await Promise.race([lookup("api.github.com"), new Promise((_, r) => setTimeout(() => r(new Error("zeit")), 5000))]);
    dns = true;
  } catch {
    dns = false;
  }
  const direkt = await verbinden("140.82.112.6", 443); // Adresse von api.github.com (ohne Namensauflösung)
  const srv = createServer((c) => c.end());
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const lokal = await verbinden("127.0.0.1", srv.address().port);
  srv.close();
  return [
    { name: "keine Namensauflösung nach außen", ok: !dns, detail: dns ? "api.github.com aufgelöst" : "" },
    { name: "keine Verbindung nach außen (direkte Adresse)", ok: !direkt, detail: direkt ? "Verbindung zu 140.82.112.6:443 möglich" : "" },
    { name: "Gegenprobe: lokaler Testserver erreichbar", ok: lokal, detail: lokal ? "" : "127.0.0.1 nicht erreichbar – Tests könnten nicht laufen" },
  ];
}

/* Harmloser Beispielzustand für die Funktionsprobe (neuer Browser-Test gegen den lokalen Testserver) */
export function beispielZustand() {
  const datei = "tests/ki-isolationsprobe.spec.mjs";
  const zeilen = ['import { test, expect } from "@playwright/test";', "", 'test("Isolationsprobe: App lädt im isolierten Testauftrag", async ({ page }) => {', '  await page.goto("/index.html");', '  await expect(page.locator("body")).toBeVisible();', "});"];
  const diff = "--- /dev/null\n+++ b/" + datei + "\n@@ -0,0 +1," + zeilen.length + " @@\n" + zeilen.map((z) => "+" + z).join("\n") + "\n";
  return { version: 2, start: Date.now(), stoerung: { id: "isolationsprobe", fehlerkennung: "probe" }, versuche: [], kiAufrufe: 0, neurons: 0, offen: { nr: 1, diff, ursache: "Probe", wahrscheinlichkeit: 1, begruendung: "Funktionsprobe", tests: [datei], risiko: null }, ende: null };
}

const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli) {
  if (process.argv.includes("--beispiel")) {
    console.log(JSON.stringify(beispielZustand()));
    process.exit(0);
  }
  const i = process.argv.indexOf("--dateien");
  const pfade = i > 0 ? String(process.argv[i + 1] || "").split(",") : [];
  const P = [umgebungFrei(), ...fremdeProzesse(), ...rechte(), ablaufDateien(pfade), heimRunner(), zugangsDateien(), ...(await netz())];
  for (const p of P) console.log((p.ok ? "✓ " : "✗ ") + p.name + (p.detail ? " – " + p.detail : ""));
  const schlecht = P.filter((p) => !p.ok).length;
  console.log(schlecht ? "\nISOLATION UNZUREICHEND: " + schlecht + " Prüfung(en) nicht bestanden – Korrekturablauf nicht aktivieren." : "\nIsolation bestanden: " + P.length + " Prüfungen.");
  process.exit(schlecht ? 1 : 0);
}
