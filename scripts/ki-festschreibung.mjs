/* Festgeschriebener Stand für Blindtestrunden (ab 2.64) – entkoppelt Blindtests von späteren Veröffentlichungen auf main.

   Problem bis 2.63: Der geschützte Korrekturablauf läuft nur auf main und immer auf dem neuesten Stand (github.sha).
   Eine Blindtestrunde muss auf einem unveränderten Werkzeugstand laufen; also durfte während der Runde nichts
   veröffentlicht werden, das scripts/ki-* ändert.

   Lösung: Die Runde wird in scripts/ki-uebung/festschreibung.json auf main festgeschrieben (nur per Pull Request, also
   geprüft und vom Gründer freigegeben). Jeder Auftrag des Ablaufs prüft ZUERST mit dem Programm des aktuellen main:
     1. Übung gehört zur Runde, Runde nicht abgelaufen;
     2. Modell und Verfahren des Laufs = festgeschriebene Werte (keine Vermischung);
     3. der Ablauf selbst (.github/workflows/ki-korrektur.yml) ist seit der Festschreibung byte-gleich (Prüfsumme) –
        Berechtigungen und Auftragstrennung können sich also nicht geändert haben;
     4. der Stand ist ein Vorgänger von main (also über einen geprüften Pull Request hineingekommen – nie ein beliebiger
        oder fremder Commit) und der Testlauf „Tests“ war auf genau diesem Stand erfolgreich;
     5. der KI-Worker meldet dieselbe Version wie festgeschrieben.
   Erst dann wird die Arbeitskopie auf den festen Stand umgestellt. Schlägt eine Prüfung fehl, endet der Lauf ohne
   KI-Aufruf („Runde ungültig“) – er fällt NIE still auf main zurück. Ohne Festschreibung bleibt alles wie bisher.
   Es gibt keine zusätzlichen Rechte: geprüft wird mit den Rechten, die der jeweilige Auftrag ohnehin hat. */
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const FEST_DATEI = "scripts/ki-uebung/festschreibung.json";
export const ABLAUF_DATEI = ".github/workflows/ki-korrektur.yml";
const UEBUNG_RE = /^(fehler|verbesserung)-[0-9]{1,2}$/;
const SHA_RE = /^[0-9a-f]{40}$/;
const VERFAHREN_FEST = ["bloecke", "funktion", "zeilen", "zweistufig", "gezielt", "sparsam"];

export const ablaufHash = (text) => createHash("sha256").update(String(text)).digest("hex");

/* Formale Prüfung der Datei (alles Pflicht; unbekannte Felder werden abgelehnt, damit nichts unbemerkt mitwirkt) */
export function festFormPruefen(f) {
  const erlaubt = ["runde", "stand", "uebungen", "modell", "verfahren", "ablaufHash", "kiVersion", "bis", "hinweis"];
  if (!f || typeof f !== "object" || Array.isArray(f)) return { ok: false, grund: "keine gültige Festschreibung" };
  const fremd = Object.keys(f).filter((k) => !erlaubt.includes(k));
  if (fremd.length) return { ok: false, grund: "unbekannte Felder: " + fremd.join(", ") };
  if (!/^[\w.-]{1,30}$/.test(f.runde || "")) return { ok: false, grund: "Runde fehlt" };
  if (!SHA_RE.test(f.stand || "")) return { ok: false, grund: "Stand muss eine vollständige Commit-Kennung sein" };
  if (!Array.isArray(f.uebungen) || !f.uebungen.length || f.uebungen.length > 12 || !f.uebungen.every((u) => UEBUNG_RE.test(u))) return { ok: false, grund: "Übungsliste ungültig" };
  if (!/^@cf\/[\w.-]+\/[\w.-]+$/.test(f.modell || "")) return { ok: false, grund: "Modell ungültig" };
  if (!VERFAHREN_FEST.includes(f.verfahren)) return { ok: false, grund: "Verfahren ungültig" };
  if (!/^[0-9a-f]{64}$/.test(f.ablaufHash || "")) return { ok: false, grund: "Prüfsumme des Ablaufs fehlt" };
  if (!/^\d+\.\d+\.\d+$/.test(f.kiVersion || "")) return { ok: false, grund: "KI-Worker-Version fehlt" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.bis || "")) return { ok: false, grund: "Enddatum fehlt" };
  return { ok: true };
}

export function festLaden(root = ROOT) {
  const p = join(root, FEST_DATEI);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return { kaputt: true };
  }
}

/* Lokale Prüfungen (ohne Netz). Ergebnis:
   { fest: false }                    → Übung gehört zu keiner Festschreibung: wie bisher auf main
   { fest: true, ok: true, stand }    → weiter mit Netzprüfungen
   { fest: true, ok: false, grund }   → Lauf beenden (nie Rückfall auf main) */
export function festPruefen({ fest, uebung, heute, ablaufText, modell, verfahren }) {
  if (!fest) return { fest: false };
  if (fest.kaputt) return { fest: true, ok: false, grund: "Festschreibung nicht lesbar" };
  const F = festFormPruefen(fest);
  if (!F.ok) return { fest: true, ok: false, grund: F.grund };
  if (!fest.uebungen.includes(uebung)) return { fest: false };
  if (heute > fest.bis) return { fest: true, ok: false, grund: "Runde " + fest.runde + " ist abgelaufen (bis " + fest.bis + ")" };
  if (modell !== fest.modell) return { fest: true, ok: false, grund: "Modell " + (modell || "Voreinstellung") + " ≠ festgeschrieben " + fest.modell };
  if (verfahren !== fest.verfahren) return { fest: true, ok: false, grund: "Verfahren " + verfahren + " ≠ festgeschrieben " + fest.verfahren };
  if (ablaufHash(ablaufText) !== fest.ablaufHash) return { fest: true, ok: false, grund: "Ablauf ki-korrektur.yml seit der Festschreibung geändert – Runde ungültig" };
  return { fest: true, ok: true, stand: fest.stand };
}

/* Netzprüfungen mit den vorhandenen Rechten des Auftrags (contents: read; Testläufe nur mit actions: read). */
export async function standPruefen({ fest, head, api, testsPruefen = true }) {
  const c = await api("GET", "/compare/" + fest.stand + "..." + head);
  if (!c || c.status !== 200) return { ok: false, grund: "Vergleich mit main nicht möglich" };
  if (!["ahead", "identical"].includes(c.j.status)) return { ok: false, grund: "Stand ist kein Vorgänger von main (" + c.j.status + ")" };
  if (testsPruefen) {
    const r = await api("GET", "/actions/runs?head_sha=" + fest.stand + "&event=push&per_page=50");
    if (!r || r.status !== 200) return { ok: false, grund: "Testläufe nicht abrufbar" };
    const gut = (r.j.workflow_runs || []).some((l) => l.name === "Tests" && l.head_branch === "main" && l.conclusion === "success" && l.head_sha === fest.stand);
    if (!gut) return { ok: false, grund: "kein erfolgreicher Testlauf „Tests“ auf dem festgeschriebenen Stand" };
  }
  return { ok: true };
}

export async function kiVersionPruefen({ fest, url, fetchFn = fetch }) {
  try {
    const r = await fetchFn(url, { headers: { origin: "https://vivalink-management.github.io" } });
    const j = await r.json();
    if (j && j.version === fest.kiVersion) return { ok: true, version: j.version };
    return { ok: false, grund: "KI-Worker " + ((j && j.version) || "unbekannt") + " ≠ festgeschrieben " + fest.kiVersion };
  } catch {
    return { ok: false, grund: "KI-Worker-Version nicht abrufbar" };
  }
}

/* Entwurf einer Festschreibung für einen Stand (vom Entwickler erzeugt, wirksam erst nach geprüftem Pull Request). */
export function festEntwurf({ runde, stand, uebungen, modell, verfahren, kiVersion, bis, ablaufText }) {
  const f = { runde, stand, uebungen, modell, verfahren, ablaufHash: ablaufHash(ablaufText), kiVersion, bis };
  const F = festFormPruefen(f);
  return F.ok ? { ok: true, fest: f } : { ok: false, grund: F.grund };
}

/* Aufruf (Entwickler, lokal): node scripts/ki-festschreibung.mjs entwurf <runde> <stand-40-stellig> <übungen,kommagetrennt> <modell> <verfahren> <ki-version> <bis>
   Liest die Ablaufdatei GENAU dieses Standes (git show) und gibt die Festschreibung aus. Wirksam erst nach geprüftem
   Pull Request auf main. Der Ablauf darf zwischen Stand und Runde nicht geändert werden (sonst ist die Runde ungültig). */
const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli && process.argv[2] === "entwurf") {
  const { execFileSync } = await import("node:child_process");
  const [runde, stand, ue, modell, verfahren, kiVersion, bis] = process.argv.slice(3);
  let ablaufText = "";
  try {
    ablaufText = execFileSync("git", ["show", stand + ":" + ABLAUF_DATEI], { encoding: "utf8" });
  } catch {
    console.error("Ablaufdatei auf diesem Stand nicht lesbar");
    process.exit(1);
  }
  const r = festEntwurf({ runde, stand, uebungen: String(ue || "").split(","), modell, verfahren, kiVersion, bis, ablaufText });
  if (!r.ok) {
    console.error(r.grund);
    process.exit(1);
  }
  console.log(JSON.stringify(r.fest, null, 2));
}
