/* Gemeinsame Auftragswarteschlange (ab 2.41, Agent 1.6.0): Anzeige und Mitarbeit der App.
   Der Agent ist der zentrale Taktgeber (server/agent-auftrag.mjs). Die App
   - zeigt offene und kürzlich abgeschlossene Aufträge mit Status, Schritten, Nachweis und Prüfung,
   - führt Aufträge aus, die verschlüsselte Unternehmensdaten brauchen (nur auf dem Gerät) und meldet dem Agenten nur
     technischen Status und Anzahlen zurück (ok, art, anzahl – keine Inhalte),
   - koppelt das Claude-Postfach (nur die Prüfsumme des Postfach-Schlüssels, nie das Token),
   - zeigt die Zusammenfassung v2 als Vorschau; die Übertragung bleibt serverseitig AUS (Freigeben deaktiviert),
     Widerruf ist immer möglich.
   Aufträge werden nie als „abgeschlossen“ gezeigt, nur weil ein Vorschlag oder Auftrag existiert: Status kommt vom Agenten. */
let AUF = { daten: null, zf: null, at: 0, fehler: null, laeuft: false };
const AUF_APP_MS = 30 * 60e3; // App-Aufträge höchstens alle 30 Minuten abholen

/* Übersicht und Zusammenfassungs-Status laden (beim Öffnen des Agenten) */
async function auftraegeLaden() {
  if (!agentUrl()) return null;
  try {
    const [d, z] = await Promise.all([agentCall("auftraege", { aktion: "liste" }), agentCall("zusammenfassung", { aktion: "status" }).catch(() => null)]);
    AUF = { ...AUF, daten: d, zf: z, at: Date.now(), fehler: null };
  } catch (e) {
    AUF.fehler = e.status === 404 || e.status === 503 ? "Agent noch ohne Auftragswarteschlange (Version 1.6.0 nötig)" : e.message;
  }
  return AUF.daten;
}

/* App-Aufträge ausführen: nur lokale, interne Arbeit; Rückmeldung ohne Inhalte */
async function auftraegeAppAusfuehren(T = S, now = Date.now()) {
  if (!agentUrl() || AUF.laeuft) return 0;
  const last = (await kvGet("auftrag-app-at").catch(() => 0)) || 0;
  if (now - last < AUF_APP_MS) return 0;
  AUF.laeuft = true;
  let n = 0;
  try {
    await kvPut("auftrag-app-at", now).catch(() => {});
    const r = await act("agent.auftrag_app", "auto", () => agentCall("auftraege", { aktion: "app_holen" }));
    for (const a of (r && r.auftraege) || []) {
      let e;
      try {
        e = auftragAppSchritt(a, T);
      } catch (err) {
        e = { ok: false, art: a.art };
      }
      await agentCall("auftraege", { aktion: "app_ergebnis", id: a.id, ver: a.ver, ergebnis: e }).catch(() => null);
      n++;
    }
    if (n) await save().catch(() => {});
  } catch (e) {
    /* Agent nicht erreichbar oder Not-Aus: nächster Versuch beim nächsten Abruf */
  } finally {
    AUF.laeuft = false;
  }
  return n;
}
/* Ein App-Auftrag: Ergebnis nur { ok, art, anzahl } */
function auftragAppSchritt(a, T = S) {
  const art = a.art;
  if (art === "appstore_live") {
    // Beobachtung des Agenten als Einschätzung ins Gedächtnis (zur Bestätigung) – nie als bestätigter Fakt
    const v = a.kontext && typeof a.kontext.version === "string" ? a.kontext.version.replace(/[^0-9A-Za-z.\-]/g, "").slice(0, 12) : "";
    const title = "Kunden-App im App Store" + (v ? " (Version " + v + ")" : "");
    const da = (T.memory || []).some((m) => !m.deleted && m.title === title);
    if (!da) {
      const n = { id: uid(), cat: "App", title, text: "Der Hintergrund-Agent hat die Kunden-App öffentlich im App Store gefunden" + (v ? " (Version " + v + ")" : "") + ". Ob die Markteinführung damit begonnen hat, entscheidest du – bitte bestätigen oder korrigieren.", status: "estimate", date: today(), reason: "Beobachtung des Hintergrund-Agenten (Auftrag " + String(a.id).slice(0, 8) + ")", result: "", private: false, active: true, createdAt: Date.now(), dev: T.dev, src: "agent" };
      touch(n);
      T.memory.push(n);
    }
    return { ok: true, art, anzahl: da ? 0 : 1 };
  }
  if (art === "ueberfaellige_aufgaben") {
    const t = today();
    const n = (T.tasks || []).filter((x) => !x.deleted && !x.done && x.due && x.due < t).length;
    return { ok: true, art, anzahl: n };
  }
  if (art === "claude_ergebnis") return { ok: true, art, anzahl: 0 }; // Ergebnisse kommen über das Postfach (taskFetch)
  return { ok: false, art };
}

/* Claude-Postfach koppeln: nur die Prüfsumme (40 Zeichen), aus der der Server den Postfach-Schlüssel kennt */
async function auftragClaudeKoppeln() {
  const c = typeof taskCfg === "function" ? await taskCfg() : null;
  if (!c) throw new Error("Zuerst die Claude-Aufgaben einrichten (Mehr › Claude-Aufgaben)");
  const h = await sha256("vivalink-task:" + c.token);
  if (!h) throw new Error("Prüfsumme auf diesem Gerät nicht verfügbar");
  return agentCall("claude/koppeln", { k: h.slice(0, 40) });
}

const AUF_TON = { erkannt: "mut", geplant: "mut", wartet_ausfuehrung: "warn", in_bearbeitung: "warn", wartet_claude: "warn", wartet_app: "warn", wartet_gruender: "warn", ausgefuehrt: "", in_pruefung: "", erfolgreich: "ok", fehlgeschlagen: "bad", abgebrochen: "mut", nicht_mehr_noetig: "mut" };
const AUF_STUFEN = [
  ["erstellt", "Auftrag erstellt"],
  ["uebermittelt", "übermittelt"],
  ["angenommen", "angenommen"],
  ["eingegangen", "Ergebnis eingegangen"],
  ["geprueft", "überprüft"],
];
function auftragHtml(a, offen) {
  const ton = AUF_TON[a.status] || "";
  const stufen = a.claude ? `<div class="mut" style="font-size:13px">Claude: ${AUF_STUFEN.map(([k, n]) => (a.claude[k] ? "✓ " : "○ ") + n).join(" · ")}</div>` : "";
  const plan = (a.plan || []).length ? `<ol class="mut" style="font-size:13px;margin:4px 0 0 18px;padding:0">${a.plan.map((p) => `<li>${esc(p.werkzeug)} – ${esc(p.status || "offen")}${p.ergebnis ? ": " + esc(p.ergebnis) : ""}</li>`).join("")}</ol>` : "";
  const nachweis = (a.nachweis || []).length ? `<div class="mut" style="font-size:13px">Nachweis: ${a.nachweis.slice(-3).map(esc).join(" · ")}</div>` : "";
  const pr = a.pruefung ? `<div style="font-size:13px" class="${a.pruefung.ok ? "t-ok" : "t-warn"}">Prüfung: ${esc(a.pruefung.text || (a.pruefung.ok ? "bestanden" : "nicht bestanden"))}</div>` : "";
  return `<details class="card agauf" data-id="${esc(a.id)}"><summary><span class="chip ${ton}">${esc(a.statusName || a.status)}</span> ${esc(a.titel)}</summary>
<div class="mut" style="font-size:13px">${esc(a.ausfuehrer)} · ${esc(a.dringlichkeit || "")} · angelegt ${agTime(a.created)}${a.versuche ? " · Versuche " + a.versuche : ""}</div>${stufen}${plan}${nachweis}${pr}
${offen ? `<button class="s" data-a="agAufStop" data-id="${esc(a.id)}">Auftrag abbrechen</button>` : ""}</details>`;
}
function auftraegeHtml() {
  const d = AUF.daten;
  if (!d) return `<p class="mut" id="agAufLeer">${esc(AUF.fehler || "Wird geladen …")}</p>`;
  const m = d.metrik7 || {};
  const lb = d.lagebild;
  const ln = d.lernen;
  return `<div id="agAuf">${lb ? `<div class="card"><b>Lagebild</b><p style="margin:4px 0">${esc(lb.kurz || "")}</p><div class="mut" style="font-size:13px">Stand ${agTime(lb.at)}</div></div>` : ""}
<h3>Offen (${d.offen.length})</h3>${d.offen.length ? d.offen.map((a) => auftragHtml(a, true)).join("") : `<p class="mut">Keine offenen Aufträge – der Agent legt sie bei Veränderungen selbst an.</p>`}
${d.zuletzt.length ? `<h3>Zuletzt (14 Tage)</h3>${d.zuletzt.slice(0, 10).map((a) => auftragHtml(a, false)).join("")}` : ""}
<div class="mut" style="font-size:13px">Letzte 7 Tage</div><div class="kv"><span>angelegt</span><b>${m.erkannt || 0}</b></div><div class="kv"><span>erfolgreich</span><b>${m.erfolgreich || 0}</b></div><div class="kv"><span>fehlgeschlagen</span><b>${m.fehlgeschlagen || 0}</b></div>
${ln ? `<div class="kv"><span>Lernstand</span><b>${esc(ln.kurz || "–")}</b></div>` : ""}
<div class="kv"><span>Claude-Postfach</span><b>${d.claudeGekoppelt ? "gekoppelt" : "nicht gekoppelt"}</b></div>
<button data-a="agAufClaude">${d.claudeGekoppelt ? "Claude-Postfach erneut koppeln" : "Claude-Postfach koppeln"}</button>
<p class="mut" style="font-size:13px">Claude arbeitet Aufträge nur ab, wenn eine geplante Claude-Aufgabe läuft (kein automatischer Aufruf). Übertragen wird nur eine Prüfsumme des Postfachs, nie das Token.</p></div>`;
}
function zusammenfassungHtml() {
  const z = AUF.zf;
  let v = null;
  try {
    v = zfBauen(S, Date.now(), z ? z.epoche || 0 : 0);
  } catch (e) {
    v = null;
  }
  const felder = z && z.felder ? Object.entries(z.felder) : [];
  return `<div id="agZf"><p>${z && z.aktiv ? "Übertragung serverseitig verfügbar." : "<b>Übertragung ausgeschaltet.</b> Es wird nichts gesendet; die Aktivierung braucht deine ausdrückliche Freigabe."}</p>
<div class="kv"><span>Status</span><b>${z ? (z.an ? "freigegeben" : "nicht freigegeben") + " · Epoche " + (z.epoche || 0) : "unbekannt"}</b></div>
${v ? `<h3>Vorschau (nur Kategorien und Zahlen)</h3><ul class="mut" style="font-size:13px;margin:0 0 0 18px;padding:0">${zfVorschau(v).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
${felder.length ? `<details class="agd"><summary class="mut">Vollständige Feldliste (${felder.length})</summary><ul class="mut" style="font-size:13px;margin:0 0 0 18px;padding:0">${felder.map(([k, t]) => `<li><b>${esc(k)}</b>: ${esc(t)}</li>`).join("")}</ul></details>` : ""}
<p class="mut" style="font-size:13px">Nie enthalten: Aufgabentitel, Gedächtnis, Chats, Namen, Kundendaten, Beträge, Zugangsdaten.</p>
<div class="row"><button data-a="agZfFrei" disabled aria-disabled="true">Freigeben (ausgeschaltet)</button><button data-a="agZfWiderruf">Widerrufen und löschen</button></div></div>`;
}
async function auftragAction(a, id, b) {
  let msg = "";
  try {
    if (a === "agAufStop") {
      const aid = b && b.dataset.id;
      await act("agent.auftrag_abbrechen", "gruender", () => agentCall("auftraege", { aktion: "abbrechen", id: aid }));
      msg = "Auftrag abgebrochen";
    } else if (a === "agAufClaude") {
      await act("agent.claude_koppeln", "gruender", () => auftragClaudeKoppeln());
      msg = "Claude-Postfach gekoppelt";
    } else if (a === "agZfWiderruf") {
      const r = await act("agent.zf_widerrufen", "gruender", () => agentCall("zusammenfassung", { aktion: "widerrufen" }));
      msg = r && r.geloescht ? "Widerrufen – gespeicherte Zusammenfassung gelöscht" : "Widerrufen";
    } else return false;
  } catch (e) {
    msg = "Nicht möglich: " + e.message;
  }
  await auftraegeLaden();
  agentLocal(msg);
  return true;
}
