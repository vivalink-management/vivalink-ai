/* Gemeinsame Auftragswarteschlange (ab 2.41, Agent 1.6.0): Anzeige und Mitarbeit der App.
   Der Agent ist der zentrale Taktgeber (server/agent-auftrag.mjs). Die App
   - zeigt offene und kürzlich abgeschlossene Aufträge mit Status, Schritten, Nachweis und Prüfung,
   - führt Aufträge aus, die verschlüsselte Unternehmensdaten brauchen (nur auf dem Gerät) und meldet dem Agenten nur
     technischen Status und Anzahlen zurück (ok, art, anzahl – keine Inhalte),
   - koppelt das Claude-Postfach (nur die Prüfsumme des Postfach-Schlüssels, nie das Token),
   - zeigt die Zusammenfassung v2 als Vorschau; ab 2.41.1 kann der Gründer sie nach ausdrücklicher Bestätigung
     freigeben. Erst dann sendet die App sie (nur Kategorien und Zahlen) und erneuert sie höchstens alle 12 Stunden.
     Widerruf ist immer möglich und löscht beim Agenten sofort.
   Aufträge werden nie als „abgeschlossen“ gezeigt, nur weil ein Vorschlag oder Auftrag existiert: Status kommt vom Agenten. */
let AUF = { daten: null, zf: null, at: 0, fehler: null, laeuft: false, zfFrage: false, zfFehler: null };
const ZF_ERNEUERN_MS = 12 * 3600e3; // freigegebene Zusammenfassung höchstens alle 12 Stunden erneuern
/* Verständliche Fehlermeldungen (statt „Fehler 423“) */
function zfFehlerText(e) {
  const s = e && e.status;
  const f = (e && e.j && (e.j.fehler || e.j.error)) || (e && e.message) || "";
  if (e && e.code === "netz") return "Der Hintergrund-Agent ist gerade nicht erreichbar (Internetverbindung prüfen). Es wurde nichts übertragen; die App versucht es später erneut.";
  if (e && e.code === "kopplung") return "Zuerst die Synchronisierung einrichten (Mehr › Synchronisierung).";
  if (s === 423) return "Die Übertragung ist beim Agenten ausgeschaltet. Es wurde nichts übertragen.";
  if (s === 403) return "Dieses Gerät ist dem Agenten nicht zugeordnet. Es wurde nichts übertragen.";
  if (s === 422 && /Freigabe/.test(f)) return "Die Freigabe ist nicht mehr gültig (z. B. nach einem Widerruf auf einem anderen Gerät). Bitte erneut freigeben.";
  if (s === 422) return "Der Agent hat die Zusammenfassung abgelehnt (" + String(f).slice(0, 120) + "). Es wurde nichts gespeichert.";
  if (s === 429) return "Zu viele Anfragen – bitte in einigen Minuten erneut versuchen.";
  return "Nicht möglich: " + String(f || "unbekannter Fehler").slice(0, 160);
}
/* Im Hintergrund erneuern (aus agentRefresh): nur wenn auf diesem Gerät schon einmal freigegeben und gesendet wurde */
async function zfAutoErneuern(T = S, now = Date.now()) {
  const last = await kvGet("zf-gesendet").catch(() => null);
  if (!last || now - last.at < ZF_ERNEUERN_MS) return 0;
  const z = await agentCall("zusammenfassung", { aktion: "status" });
  AUF.zf = z;
  if (!z.aktiv || !z.an) {
    await kvPut("zf-gesendet", null).catch(() => {}); // anderswo widerrufen: nichts mehr senden
    return 0;
  }
  try {
    const r = await zfSenden(T, now);
    AUF.zfFehler = r.ok ? null : r.grund || null;
    return r.ok && !r.uebersprungen ? 1 : 0;
  } catch (e) {
    AUF.zfFehler = zfFehlerText(e);
    return 0;
  }
}
/* Zusammenfassung bauen und senden – nur mit gültiger Freigabe (Status vom Agenten) */
async function zfSenden(T = S, now = Date.now(), { erzwingen = false } = {}) {
  const z = AUF.zf;
  if (!z || !z.aktiv || !z.an) return { ok: false, grund: "nicht freigegeben" };
  const last = (await kvGet("zf-gesendet").catch(() => null)) || null;
  if (!erzwingen && last && last.epoche === z.epoche && now - last.at < ZF_ERNEUERN_MS) return { ok: true, uebersprungen: true };
  const v = zfBauen(T, now, z.epoche || 0);
  const r = await act("agent.zf_senden", "auto", () => agentCall("zusammenfassung", { aktion: "speichern", zusammenfassung: v }));
  if (r && r.refused) return { ok: false, grund: r.error };
  await kvPut("zf-gesendet", { at: now, epoche: z.epoche || 0, hash: r && r.hash }).catch(() => {});
  return { ok: true, hash: r && r.hash };
}
const AUF_APP_MS = 30 * 60e3; // App-Aufträge höchstens alle 30 Minuten abholen

/* Übersicht und Zusammenfassungs-Status laden (beim Öffnen des Agenten) */
async function auftraegeLaden() {
  if (!agentUrl()) return null;
  try {
    const [d, z] = await Promise.all([agentCall("auftraege", { aktion: "liste" }), agentCall("zusammenfassung", { aktion: "status" }).catch(() => null)]);
    AUF = { ...AUF, daten: d, zf: z, at: Date.now(), fehler: null };
    // freigegeben: regelmäßig erneuern (höchstens alle 12 Stunden), Fehler sichtbar statt still
    if (z && z.aktiv && z.an && !(z.gespeichert && !z.gespeichert.veraltet && Date.now() - z.gespeichert.erstellt < ZF_ERNEUERN_MS)) {
      try {
        const r = await zfSenden(S, Date.now(), { erzwingen: !z.gespeichert });
        if (r.ok && !r.uebersprungen) AUF.zf = await agentCall("zusammenfassung", { aktion: "status" }).catch(() => AUF.zf);
        AUF.zfFehler = r.ok ? null : r.grund || null;
      } catch (e) {
        AUF.zfFehler = zfFehlerText(e);
      }
    }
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
/* ab 2.41.1: Nachweis, dass KI-Gegenstelle, Claude und App tatsächlich mit dem Agenten zusammenarbeiten */
function zusammenarbeitHtml(z) {
  if (!z) return "";
  const t = (x) => (x ? agTime(x) : "noch nie");
  const ki = z.ki || {};
  const kiTxt = ki.letzterOk ? "zuletzt erfolgreich " + t(ki.letzterOk.at) + (ki.letzterOk.version ? " (Version " + ki.letzterOk.version + ")" : "") : ki.letzter ? "zuletzt versucht " + t(ki.letzter.at) + " – nicht erreichbar" : "noch nicht genutzt";
  const cl = z.claude || {};
  const app = z.app || {};
  return `<div id="agZusammenarbeit"><div class="mut" style="font-size:13px">Zusammenarbeit</div>
<div class="kv"><span>KI-Gegenstelle</span><b>${esc(kiTxt)}${ki.heute != null ? " · heute " + esc(String(ki.heute)) + "/" + esc(String(ki.maxJeTag || 6)) : ""}</b></div>
<div class="kv"><span>Claude-Sitzung</span><b>${esc(t(cl.letzteSitzung && cl.letzteSitzung.at ? cl.letzteSitzung.at : cl.letzteSitzung))}${cl.abgeholtHeute ? " · heute " + esc(String(cl.abgeholtHeute)) + " Auftrag/Aufträge" : ""}</b></div>
<div class="kv"><span>App-Abruf</span><b>${esc(t(app.letzterAbruf && app.letzterAbruf.at ? app.letzterAbruf.at : app.letzterAbruf))}</b></div></div>`;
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
${zusammenarbeitHtml(d.zusammenarbeit)}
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
  const g = z && z.gespeichert;
  const zeit = (t) => (t ? new Date(t).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "–");
  const status = !z ? "unbekannt (Agent nicht erreichbar)" : !z.aktiv ? "beim Agenten ausgeschaltet" : z.an ? "freigegeben seit " + zeit(z.seit) : "nicht freigegeben";
  const kopf = !z ? `<p class="mut">Status konnte nicht geladen werden – es wird nichts übertragen.</p>` : !z.aktiv ? `<p><b>Übertragung beim Agenten ausgeschaltet.</b> Es wird nichts gesendet.</p>` : z.an ? `<p><b>Freigegeben.</b> Die App überträgt die Zusammenfassung (nur Kategorien und Zahlen) und erneuert sie höchstens alle 12 Stunden.</p>` : `<p><b>Nicht freigegeben.</b> Es wird nichts gesendet, bis du ausdrücklich freigibst.</p>`;
  const frage = AUF.zfFrage
    ? `<div class="card rec warn" id="agZfFrage"><b>Zusammenfassung an den Hintergrund-Agenten freigeben?</b><p>Übertragen werden nur die Kategorien und Zahlen aus der Vorschau oben – nie Aufgabentitel, Gedächtnis, Chats, Namen, Kundendaten, Beträge oder Zugangsdaten. Der Agent nutzt sie, um Probleme früher zu erkennen. Widerruf jederzeit, er löscht sofort.</p><div class="row"><button class="p" data-a="agZfJa">Ja, freigeben</button><button data-a="agZfNein">Abbrechen</button></div></div>`
    : "";
  const knopf = !z || !z.aktiv ? `<button data-a="agZfFrei" disabled aria-disabled="true">Freigeben (nicht verfügbar)</button>` : z.an ? `<button data-a="agZfJetzt">Jetzt übertragen</button>` : `<button class="p" data-a="agZfFrei">Freigeben …</button>`;
  return `<div id="agZf">${kopf}
<div class="kv"><span>Status</span><b>${esc(status)}${z ? " · Epoche " + (z.epoche || 0) : ""}</b></div>
${z && z.an ? `<div class="kv"><span>Zuletzt übertragen</span><b>${g ? esc(zeit(g.erstellt)) + (g.veraltet ? " (veraltet)" : "") : "noch nicht"}</b></div>${g ? `<div class="kv"><span>Prüfsumme</span><b>${esc(g.hash || "–")}</b></div>` : ""}` : ""}
${AUF.zfFehler ? `<div class="card rec warn" id="agZfFehler">${esc(AUF.zfFehler)}</div>` : ""}
${v ? `<h3>Vorschau (nur Kategorien und Zahlen)</h3><ul class="mut" style="font-size:13px;margin:0 0 0 18px;padding:0">${zfVorschau(v).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
${felder.length ? `<details class="agd"><summary class="mut">Vollständige Feldliste (${felder.length})</summary><ul class="mut" style="font-size:13px;margin:0 0 0 18px;padding:0">${felder.map(([k, t]) => `<li><b>${esc(k)}</b>: ${esc(t)}</li>`).join("")}</ul></details>` : ""}
<p class="mut" style="font-size:13px">Nie enthalten: Aufgabentitel, Gedächtnis, Chats, Namen, Kundendaten, Beträge, Zugangsdaten.</p>
${frage}<div class="row">${frage ? "" : knopf}<button data-a="agZfWiderruf">Widerrufen und löschen</button></div></div>`;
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
    } else if (a === "agZfFrei") {
      // erster Schritt: nur Bestätigungsabfrage anzeigen (nichts senden)
      AUF.zfFrage = true;
      AUF.zfFehler = null;
      agentLocal();
      setTimeout(() => ($("#agZfFrage") || {}).scrollIntoView && $("#agZfFrage").scrollIntoView({ block: "center" }), 50);
      return true;
    } else if (a === "agZfNein") {
      AUF.zfFrage = false;
      agentLocal("Freigabe abgebrochen – nichts übertragen");
      return true;
    } else if (a === "agZfJa" || a === "agZfJetzt") {
      AUF.zfFrage = false;
      try {
        if (a === "agZfJa") {
          const r = await act("agent.zf_freigeben", "gruender", () => agentCall("zusammenfassung", { aktion: "freigeben" }));
          if (r && r.refused) throw new Error(r.error);
          AUF.zf = await agentCall("zusammenfassung", { aktion: "status" });
        }
        const s2 = await zfSenden(S, Date.now(), { erzwingen: true });
        if (!s2.ok) throw new Error(s2.grund || "nicht übertragen");
        AUF.zfFehler = null;
        msg = a === "agZfJa" ? "Freigegeben und übertragen (Prüfsumme " + (s2.hash || "–") + ")" : "Übertragen (Prüfsumme " + (s2.hash || "–") + ")";
      } catch (e) {
        AUF.zfFehler = zfFehlerText(e);
        msg = a === "agZfJa" && AUF.zf && AUF.zf.an ? "Freigegeben, aber Übertragung fehlgeschlagen – siehe Hinweis" : "Nicht möglich – siehe Hinweis";
      }
    } else if (a === "agZfWiderruf") {
      AUF.zfFrage = false;
      try {
        const r = await act("agent.zf_widerrufen", "gruender", () => agentCall("zusammenfassung", { aktion: "widerrufen" }));
        await kvPut("zf-gesendet", null).catch(() => {});
        AUF.zfFehler = null;
        msg = r && r.geloescht ? "Widerrufen – beim Agenten gelöscht, es wird nichts mehr übertragen" : "Widerrufen";
      } catch (e) {
        AUF.zfFehler = zfFehlerText(e);
        msg = "Widerruf nicht möglich – siehe Hinweis";
      }
    } else return false;
  } catch (e) {
    msg = "Nicht möglich: " + e.message;
  }
  await auftraegeLaden();
  agentLocal(msg);
  return true;
}
