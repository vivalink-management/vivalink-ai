#!/usr/bin/env node
// Brücke für geplante Claude-Aufgaben: Auftrag der Vivalink Management AI abholen, Ergebnis zurückgeben.
// Läuft in der Claude-Umgebung „Vivalink“. Das Postfach-Token setzt der Netzwerk-Proxy als geschützten
// Netzwerkschlüssel ein (Header x-vl-task-token) – es steht nie im Klartext in der Sitzung oder im Repository.
//   VL_SYNC_URL      Adresse des Workers (Standard: die in js/config.js eingetragene Adresse)
//   VL_TASK_TOKEN    nur für Tests; sonst setzt der Proxy das Token ein
// Aufruf:
//   node scripts/ki-aufgabe.mjs holen [datei]       Auftrag lesen (Ausgabe JSON) – Exit 3, wenn keiner vorliegt
//   node scripts/ki-aufgabe.mjs pruefen <ergebnis>  Ergebnis vor dem Abgeben prüfen
//   node scripts/ki-aufgabe.mjs abgeben <ergebnis>  Ergebnis zurückgeben (die App übernimmt nur Entwürfe/Vorschläge)
//   node scripts/ki-aufgabe.mjs melden wartung ok|fehler "kurzer Text ohne Unternehmensdaten"   Rückmeldung für die Überwachung
//   node scripts/ki-aufgabe.mjs alarm [datei]       offene Störungsmeldung der App (höchstens eine) – Exit 3, wenn keine vorliegt
//   node scripts/ki-aufgabe.mjs melden stoerung ok|fehler "<Kennung>: …"   Rückmeldung zu einer Störung (Kennung nennen!)
// Ergebnisformat: {"posts": <Antwort im Format vivalink-studio-plan>, "analysis": {"text": "…", "actions": <vivalink-actions>}}
import { readFile, writeFile } from "node:fs/promises";

const PLACEHOLDER = "0".repeat(64); // wird vom Proxy durch das geschützte Token ersetzt
export function api(base, token = process.env.VL_TASK_TOKEN || PLACEHOLDER) {
  const u = (box) => base.replace(/\/$/, "") + "/v1/task/" + box;
  const h = (x) => ({ "x-vl-task-token": token, ...(x || {}) });
  return {
    async get(box) {
      const r = await fetch(u(box), { headers: h() });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("Server " + r.status + (r.status === 401 ? " (Token fehlt – geschützter Netzwerkschlüssel eingerichtet?)" : ""));
      return r.json();
    },
    async put(box, body, expected) {
      const r = await fetch(u(box), { method: "PUT", headers: h({ "content-type": "application/json" }), body: JSON.stringify({ body, expected }) });
      if (r.status === 409) return { conflict: true };
      if (!r.ok) throw new Error("Server " + r.status);
      return r.json();
    },
  };
}
export async function holen(base, token) {
  const r = await api(base, token).get("out");
  if (!r) return null;
  const pkg = JSON.parse(r.body);
  if (!pkg || pkg.format !== "vivalink-task") throw new Error("Unbekanntes Auftragsformat");
  return pkg;
}
/* Prüft Form und Grenzen des Ergebnisses (die App prüft Inhalte zusätzlich auf erfundene Angaben) */
export function pruefen(res) {
  const E = [];
  if (!res || typeof res !== "object") return ["Ergebnis ist kein JSON-Objekt"];
  const posts = typeof res.posts === "string" ? safe(res.posts) : res.posts;
  if (res.posts != null) {
    if (!posts || !Array.isArray(posts.posts)) E.push("posts: erwartet {\"format\":\"vivalink-studio-plan\",\"posts\":[…]}");
    else
      posts.posts.forEach((p, i) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || "")) E.push(`posts[${i}]: Datum fehlt oder falsch`);
        if (!p.caption) E.push(`posts[${i}]: Caption fehlt`);
        if (!Array.isArray(p.slides) || !p.slides.length) E.push(`posts[${i}]: Folien fehlen`);
        if (/\[BITTE ERGÄNZEN/i.test(JSON.stringify(p))) E.push(`posts[${i}]: enthält Platzhalter – nur in Ordnung, wenn eine Angabe wirklich fehlt`);
      });
  }
  const an = res.analysis;
  if (an != null) {
    if (typeof an.text !== "string" || an.text.length < 50) E.push("analysis.text: fehlt oder zu kurz");
    const ac = typeof an.actions === "string" ? safe(an.actions) : an.actions;
    if (an.actions != null && (!ac || ac.format !== "vivalink-actions" || !Array.isArray(ac.tasks))) E.push("analysis.actions: erwartet {\"format\":\"vivalink-actions\",\"tasks\":[…]}");
    else if (ac && ac.tasks.length > 5) E.push("analysis.actions: höchstens 5 Aufgaben");
  }
  if (res.posts == null && res.analysis == null && !res.heartbeat) E.push("Weder posts noch analysis vorhanden");
  return E;
}
const safe = (t) => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};
/* Ergebnis zurückgeben. Das Postfach „in“ ist eine Liste: vorhandene, noch nicht abgeholte Einträge bleiben erhalten. */
export async function abgeben(base, res, packageId = "", token) {
  const A = api(base, token);
  const entry = { id: "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), packageId, at: new Date().toISOString(), ...res };
  for (let i = 0; i < 5; i++) {
    const cur = await A.get("in");
    let entries = [];
    if (cur) {
      const o = safe(cur.body);
      entries = o && Array.isArray(o.entries) ? o.entries : o && o.id ? [o] : [];
    }
    const body = JSON.stringify({ format: "vivalink-task-result", version: 3, entries: [...entries, entry].slice(-20) });
    const r = await A.put("in", body, cur ? cur.version : 0);
    if (!r.conflict) return { ok: true, id: entry.id };
  }
  throw new Error("Postfach belegt");
}
/* Offene Störungsmeldungen (ab App 2.16): aus dem Auftrag, ohne bereits beantwortete (Rückmeldung liegt noch im
   Postfach „in“), höchstens 7 Tage alt; die älteste zuerst. Nur technische Angaben. */
export async function alarm(base, token, now = Date.now()) {
  const A = api(base, token);
  const r = await A.get("out");
  const pkg = r ? safe(r.body) : null;
  const L = pkg && Array.isArray(pkg.alarme) ? pkg.alarme : [];
  const inn = await A.get("in");
  const o = inn ? safe(inn.body) : null;
  const answered = JSON.stringify(o && Array.isArray(o.entries) ? o.entries.filter((e) => e.heartbeat && e.heartbeat.kind === "stoerung") : []);
  return L.filter((a) => a && /^a[0-9a-z]{4,24}$/.test(a.id || "") && !answered.includes(a.id) && now - Date.parse(a.gemeldet || 0) < 7 * 864e5).sort((x, y) => Date.parse(x.gemeldet) - Date.parse(y.gemeldet))[0] || null;
}
/* Kurze Rückmeldung einer geplanten Aufgabe (z. B. Wartung) – ohne Unternehmensdaten */
export async function melden(base, kind, ok, summary, token) {
  if (!/^[a-z]{3,20}$/.test(kind)) throw new Error("Ungültige Art");
  return abgeben(base, { heartbeat: { kind, ok: !!ok, summary: String(summary || "").slice(0, 300) } }, "", token);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, file] = process.argv.slice(2);
  let base = process.env.VL_SYNC_URL;
  if (!base) {
    const cfg = await readFile(new URL("../js/config.js", import.meta.url), "utf8");
    base = (cfg.match(/VL_SYNC_URL\s*=[^"\n]*"(https:\/\/[^"]+)"/) || [])[1]; // auch „window.VL_SYNC_URL ?? "…"“
  }
  if (!base && cmd !== "pruefen") {
    console.error("Keine Worker-Adresse (VL_SYNC_URL oder js/config.js).");
    process.exit(2);
  }
  try {
    if (cmd === "holen") {
      const p = await holen(base);
      if (!p) {
        console.error("Kein Auftrag vorhanden.");
        process.exit(3);
      }
      const t = JSON.stringify(p, null, 2);
      if (file) await writeFile(file, t);
      else console.log(t);
    } else if (cmd === "pruefen" && file) {
      const E = pruefen(JSON.parse(await readFile(file, "utf8")));
      console.log(E.length ? "Probleme:\n- " + E.join("\n- ") : "Ergebnis in Ordnung.");
      process.exit(E.some((e) => !e.includes("Platzhalter")) ? 1 : 0);
    } else if (cmd === "abgeben" && file) {
      const res = JSON.parse(await readFile(file, "utf8"));
      const E = pruefen(res).filter((e) => !e.includes("Platzhalter"));
      if (E.length) throw new Error("Ergebnis fehlerhaft:\n- " + E.join("\n- "));
      const pkg = await holen(base).catch(() => null);
      console.log(JSON.stringify(await abgeben(base, res, pkg ? pkg.id : "")));
    } else if (cmd === "alarm") {
      const a = await alarm(base);
      if (!a) {
        console.error("Keine offene Störungsmeldung.");
        process.exit(3);
      }
      const t = JSON.stringify(a, null, 2);
      if (file) await writeFile(file, t);
      else console.log(t);
    } else if (cmd === "melden" && file) {
      const [, , , kind, status, ...text] = process.argv;
      console.log(JSON.stringify(await melden(base, kind, status === "ok", text.join(" "))));
    } else {
      console.error("Aufruf: node scripts/ki-aufgabe.mjs holen [datei] | alarm [datei] | pruefen <ergebnis.json> | abgeben <ergebnis.json> | melden <art> <ok|fehler> <kurzer Text>");
      process.exit(2);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
