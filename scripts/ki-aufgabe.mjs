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
//   ab 2.41 – Aufträge des Hintergrund-Agenten (Claude-Kanal, Sitzung über Einmal-Kennung im Postfach):
//   node scripts/ki-aufgabe.mjs agent-holen [datei]                  Aufträge abholen (Exit 3, wenn keiner vorliegt)
//   node scripts/ki-aufgabe.mjs agent-annehmen <datei> <id>          Auftrag annehmen (erst danach bearbeiten)
//   node scripts/ki-aufgabe.mjs agent-abgeben <datei> <id> <erg.json> Ergebnis {zusammenfassung, befunde, vorschlaege, quellen}
//   node scripts/ki-aufgabe.mjs agent-abbrechen <datei> <id> "<Grund>"
//   node scripts/ki-aufgabe.mjs agent-ki-probe [datei]                echter KI-Prüfaufruf über den Agenten (höchstens 3/Tag)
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

/* ---------- ab App 2.41: Claude-Kanal des Hintergrund-Agenten ----------
   Die geplante Aufgabe meldet sich mit einer Einmal-Kennung im Postfach (Fach „in“, Token setzt der Netzwerk-Proxy ein)
   beim Agenten an und erhält eine Sitzung (30 Min.). Danach: Aufträge abholen, annehmen, Ergebnis abgeben oder abbrechen.
   Der Agent prüft jedes Ergebnis selbst; erst danach gilt ein Auftrag als abgeschlossen. */
export async function agentPost(agentBase, pfad, body) {
  const r = await fetch(agentBase.replace(/\/$/, "") + "/v1/agent/claude/" + pfad, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let j = null;
  try {
    j = await r.json();
  } catch {
    j = null;
  }
  return { status: r.status, j };
}
export async function agentAnmelden(base, agentBase, token) {
  for (let versuch = 0; versuch < 2; versuch++) {
    const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await abgeben(base, { heartbeat: { kind: "agent", ok: true, summary: "nonce:" + nonce } }, "", token);
    const r = await agentPost(agentBase, "sitzung", { nonce });
    if (r.status === 200 && r.j && r.j.sitzung) return r.j.sitzung;
    if (r.status !== 401) throw new Error("Agent: Sitzung nicht möglich (" + r.status + (r.j && r.j.error ? ": " + r.j.error : "") + ")");
  }
  throw new Error("Agent: Einmal-Kennung nicht bestätigt (Postfach gekoppelt? App › Hintergrund-Agent › Claude-Postfach koppeln)");
}
export async function agentHolen(base, agentBase, token) {
  const sitzung = await agentAnmelden(base, agentBase, token);
  const r = await agentPost(agentBase, "auftraege", { sitzung });
  if (r.status !== 200) throw new Error("Agent: Abruf fehlgeschlagen (" + r.status + ")");
  return { sitzung, auftraege: r.j.auftraege || [] };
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
    } else if (cmd && cmd.startsWith("agent-")) {
      // Aufrufe: agent-holen [datei] · agent-annehmen <datei> <id> · agent-abgeben <datei> <id> <ergebnis.json> · agent-abbrechen <datei> <id> "<Grund>"
      let agentBase = process.env.VL_AGENT_URL;
      if (!agentBase) {
        const cfg = await readFile(new URL("../js/config.js", import.meta.url), "utf8");
        agentBase = (cfg.match(/"(https:\/\/vivalink-agent\.[a-z0-9.-]+\.workers\.dev)"/) || [])[1];
      }
      if (!agentBase) throw new Error("Keine Agent-Adresse (VL_AGENT_URL oder js/config.js)");
      const datei = file || "agent-auftrag.json";
      const [, , , , id, extra, ...rest] = process.argv;
      if (cmd === "agent-ki-probe") {
        // ab 2.43: echter, kontrollierter KI-Aufruf über den Agenten (Agent → KI-Worker → Rückfrage beim Agenten → Antwort)
        const sitzung = await agentAnmelden(base, agentBase); // nur anmelden – keine Aufträge abholen
        const r = await agentPost(agentBase, "ki-probe", { sitzung });
        console.log(JSON.stringify({ status: r.status, ...(r.j || {}) }, null, 2));
        if (r.status !== 200 || !(r.j && r.j.ok)) process.exit(1);
      } else if (cmd === "agent-holen") {
        const p = await agentHolen(base, agentBase);
        await writeFile(datei, JSON.stringify(p, null, 2));
        if (!p.auftraege.length) {
          console.error("Kein Auftrag des Agenten vorhanden.");
          process.exit(3);
        }
        console.log(JSON.stringify(p.auftraege.map((a) => ({ id: a.id, art: a.art, titel: a.titel, auftrag: a.auftrag, regeln: a.regeln, format: a.format })), null, 2));
      } else {
        const st = JSON.parse(await readFile(datei, "utf8"));
        const a = (st.auftraege || []).find((x) => x.id === id);
        if (!a) throw new Error("Auftrag " + id + " nicht in " + datei);
        let r;
        if (cmd === "agent-annehmen") {
          r = await agentPost(agentBase, "annehmen", { sitzung: st.sitzung, id, ver: a.ver });
          if (r.status === 200) (a.ver = r.j.ver), await writeFile(datei, JSON.stringify(st, null, 2));
        } else if (cmd === "agent-abgeben") r = await agentPost(agentBase, "ergebnis", { sitzung: st.sitzung, id, ver: a.ver, ergebnis: JSON.parse(await readFile(extra, "utf8")) });
        else if (cmd === "agent-abbrechen") r = await agentPost(agentBase, "abbrechen", { sitzung: st.sitzung, id, ver: a.ver, grund: [extra, ...rest].join(" ").slice(0, 200) });
        else throw new Error("Unbekannter Befehl");
        console.log(JSON.stringify({ status: r.status, ...(r.j || {}) }));
        if (r.status !== 200) process.exit(1);
      }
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
