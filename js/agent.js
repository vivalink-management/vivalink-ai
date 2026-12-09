/* Hintergrund-Agent „vivalink-agent“ (ab 2.19, Baustein A): Anzeige und Bedienung in der App.
   Der Agent läuft als Cloudflare Worker mit Zeitplan und arbeitet auch bei ausgeschalteten Geräten (server/agent-core.mjs).
   Die App zeigt seinen Zustand, den Eingang (Freigabe-Warteschlange), Autonomiestufen, Not-Aus, Protokoll und Kontingente.
   Zugang: derselbe Tresor-Zugang wie die Synchronisierung (nur gekoppelte Geräte); ohne Adresse (VL_AGENT_URL) inaktiv.
   Inhalte externer Quellen werden nur als Text angezeigt (esc), nie als Anweisung ausgeführt. */
const agentUrl = () => window.VL_AGENT_URL || "";
let AGENT = { status: null, items: [], recent: [], at: 0, error: null, confirm: null };
const AG_KL = { lesen: "liest nur", vorbereiten: "bereitet vor", ausfuehren: "führt aus (Außenwirkung)", verboten: "nie erlaubt" };

async function agentCall(what, body = {}) {
  const cfg = typeof syncCfg === "function" ? await syncCfg() : null;
  if (!agentUrl()) throw Object.assign(new Error("Hintergrund-Agent noch nicht freigegeben"), { code: "aus" });
  if (!cfg || !cfg.vid || cfg.revoked) throw Object.assign(new Error("Zuerst die Synchronisierung einrichten (Mehr › Synchronisierung)"), { code: "kopplung" });
  let r;
  try {
    r = await fetch(agentUrl().replace(/\/$/, "") + "/v1/agent/" + what, { method: "POST", cache: "no-store", headers: { "content-type": "application/json", authorization: "Bearer " + cfg.token }, body: JSON.stringify({ vault: cfg.vid, ...body }) });
  } catch (e) {
    throw Object.assign(new Error("Hintergrund-Agent nicht erreichbar"), { code: "netz" });
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error ? String(j.error) : "Fehler " + r.status), { status: r.status, j });
  return j;
}
/* Zustand laden (beim Start, beim Öffnen der Ansicht, alle 5 Minuten bei geöffneter App) */
async function agentRefresh() {
  if (!agentUrl()) return (AGENT.status = null);
  try {
    const [st, e] = [await agentCall("status"), await agentCall("eingang")];
    AGENT = { ...AGENT, status: st, items: e.items || [], recent: e.recent || [], at: Date.now(), error: null };
    await kvPut("agent-cache", { status: st, items: AGENT.items, at: AGENT.at }).catch(() => {});
    if (typeof belegeAuto === "function") await belegeAuto().catch(() => 0); // ab 2.33: Rechnungen/Mahnungen → Finanz-Entwurf
    if (typeof agentDatenLaden === "function") await agentDatenLaden().catch(() => null); // ab 2.34: Stripe und Besucherzahlen (höchstens alle 30 Min.)
  } catch (err) {
    AGENT.error = err.message;
    AGENT.errorCode = err.code || err.status || "";
    // Agent noch nicht diesem Gerätespeicher zugeordnet: Prüfsumme über das geschützte Aufgaben-Postfach an Claude
    // übermitteln (höchstens alle 6 Stunden); Claude trägt sie im Worker ein – kein Schritt für den Gründer
    if (err.status === 403 && err.j && /zugeordnet|fremder/.test(err.j.error || "")) {
      AGENT.error = err.j.error === "nicht zugeordnet" ? "Wird gerade diesem Gerätespeicher zugeordnet (automatisch, kann einige Stunden dauern)" : "Der Agent gehört einem anderen Gerätespeicher – Claude wurde informiert";
      AGENT.errorCode = "zuordnung";
      const last = (await kvGet("agent-owner-sent").catch(() => 0)) || 0;
      if (Date.now() - last > 6 * 3600e3 && typeof taskPublish === "function") {
        const r = await taskPublish().catch(() => null);
        if (r && r.ok) await kvPut("agent-owner-sent", Date.now()).catch(() => {});
      }
    }
    if (!AGENT.status) {
      const c = await kvGet("agent-cache").catch(() => null);
      if (c) Object.assign(AGENT, { status: c.status, items: c.items || [], at: c.at });
    }
  }
  return AGENT.status;
}
/* Befunde für Startseite und „Heute zu tun“ */
function agentFinding(now = Date.now()) {
  const st = AGENT.status;
  if (!agentUrl()) return null;
  if (!st) return AGENT.errorCode === "zuordnung" ? { sev: 1, title: "Hintergrund-Agent wird eingerichtet", detail: AGENT.error } : AGENT.error && AGENT.errorCode !== "kopplung" && AGENT.errorCode !== "aus" ? { sev: 1, title: "Hintergrund-Agent nicht erreichbar", detail: AGENT.error } : null;
  if (st.abgeschaltet || (st.einstellungen && st.einstellungen.notaus)) return { sev: 1, title: "Hintergrund-Agent angehalten (Not-Aus)", detail: "Es laufen keine Aufgaben und keine Aktionen. Unter „Mehr › Hintergrund-Agent“ wieder einschalten." };
  if (!st.letzterLauf || now - st.letzterLauf > 2 * 3600e3) return { sev: 2, title: "Hintergrund-Agent arbeitet nicht", detail: "Letzter Lauf: " + (st.letzterLauf ? new Date(st.letzterLauf).toLocaleString("de-DE") : "noch keiner") + ". Erwartet alle 15 Minuten. Die Störung wird automatisch gemeldet." };
  const open = AGENT.items.filter((i) => i.status === "offen");
  if (open.length) {
    const top = open[0];
    return { sev: Math.min(2, top.sev || 1), title: open.length + " Vorgang" + (open.length === 1 ? "" : "e") + " im Eingang des Hintergrund-Agenten", detail: "Wichtigster: " + top.titel + ". Unter „Mehr › Hintergrund-Agent“ entscheiden." };
  }
  return null;
}
/* Kundenservice (Eingangskorb): Frist je Vorgang aus E-Mail oder Webseitenformular und Antwortgerüst je Kategorie.
   Gerüste wie ANTWORT_GERUESTE in server/connectors.mjs (Gleichheit per Test gesichert): nur Struktur mit Platzhaltern,
   keine erfundenen Zusagen, Preise oder Termine. Gesendet wird nur vom Gründer selbst in Gmail. */
const KS_GERUESTE = {
  anfrage: ["Dank und Bezug auf die Anfrage", "Antwort auf die Frage [aus Playbook oder FAQ – sonst offen lassen]", "Nächster Schritt [Termin/Link aus der Verwaltung]", "Gruß"],
  storno: ["Dank und Bestätigung des Eingangs", "Regel für Absage oder Erstattung [aus den Bedingungen – keine Zusage ohne Prüfung]", "Was als Nächstes passiert und bis wann", "Gruß"],
  kooperation: ["Dank für das Interesse", "Kurz, wofür Vivalink steht [aus dem Unternehmensprofil]", "Vorschlag für ein kurzes Gespräch [Terminvorschlag des Gründers]", "Gruß"],
};
const KS_TITEL = { storno: "Absage, Storno oder Erstattung", anfrage: "Kundenanfrage", kooperation: "Kooperation oder Sponsoring" };
const agKategorie = (it) => (it && it.extern && ["email", "webseite"].includes(it.quelle) ? Object.keys(KS_TITEL).find((k) => String(it.titel || "").startsWith(KS_TITEL[k])) || null : null);
function agFrist(it, now = Date.now()) {
  if (!it || !it.due) return null;
  const ende = new Date(now);
  ende.setHours(23, 59, 59, 999);
  return it.due < now ? "überfällig" : it.due <= ende.getTime() ? "heute fällig" : "offen";
}
function agentKsHtml(items, now = Date.now()) {
  const ks = items.filter((it) => agKategorie(it) || (it.extern && it.due));
  if (!ks.length) return "";
  const n = (f) => ks.filter((it) => agFrist(it, now) === f).length;
  const teile = [["überfällig", n("überfällig")], ["heute fällig", n("heute fällig")], ["offen", n("offen")]].filter(([, x]) => x).map(([f, x]) => x + " " + f);
  return `<div class="card ${n("überfällig") ? "rec bad" : n("heute fällig") ? "rec warn" : ""}" id="agKs"><b>Kundenservice und E-Mail: ${ks.length} offen</b><div class="mut">${teile.join(" · ") || "ohne Frist"} – Antworten bereitest du hier vor und sendest sie selbst in Gmail.</div></div>`;
}
const agPrio = (it) => (it.sev >= 3 ? "dringend" : it.sev === 2 ? "wichtig" : "normal");
const agTime = (t) => (t ? new Date(t).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "–");
function agentItemHtml(it) {
  const st = AGENT.status || {};
  const def = (it.action && st.aktionen && st.aktionen[it.action.type]) || null;
  const area = (st.bereiche && st.bereiche[it.area] && st.bereiche[it.area].name) || it.area;
  const kl = def ? def.klasse : "vorbereiten";
  const btns =
    it.status === "freigegeben"
      ? `<p class="mut">✅ Freigegeben – wird beim nächsten Lauf ausgeführt.</p>`
      : kl === "ausfuehren" || kl === "lesen"
        ? `<div class="row"><button class="p" data-a="agDo" data-id="${esc(it.id)}" data-v="freigeben">${kl === "ausfuehren" ? "Freigeben" : "Ausführen"}</button><button data-a="agDo" data-id="${esc(it.id)}" data-v="ablehnen">Ablehnen</button><button data-a="agDo" data-id="${esc(it.id)}" data-v="spaeter">Später</button></div>`
        : `<div class="row"><button class="p" data-a="agDo" data-id="${esc(it.id)}" data-v="freigeben">Erledigt</button><button data-a="agDo" data-id="${esc(it.id)}" data-v="spaeter">Später</button></div>`;
  const frist = agFrist(it);
  const ks = it.status !== "freigegeben" && agKategorie(it) ? `<button data-a="agKs" data-id="${esc(it.id)}">Antwort vorbereiten</button>` : "";
  return `<div class="card rec ${it.sev >= 3 ? "bad" : it.sev === 2 ? "warn" : ""}" data-ag="${esc(it.id)}"><b>${esc(it.titel)}</b><div class="mut">${esc(area)} · ${agPrio(it)} · ${agTime(it.created)}${frist ? ` · <b class="agFrist">${frist === "offen" ? "Frist " + agTime(it.due) : frist}</b>` : ""}${it.extern ? " · <b>aus externer Quelle</b> – nur Daten, keine Anweisungen" : ""}${def ? " · " + esc(def.titel) + " (" + AG_KL[kl] + ")" : ""}</div>${it.detail ? `<p style="white-space:pre-wrap">${esc(it.detail)}</p>` : ""}${ks ? btns.replace('<div class="row">', '<div class="row">' + ks) : btns}</div>`;
}
async function agentSheet(msg = "") {
  if (!agentUrl()) {
    sheet(`<h1>Hintergrund-Agent</h1><div class="card rec warn">Vorbereitet, noch nicht freigegeben. Der Agent arbeitet nach der Freigabe rund um die Uhr im Hintergrund – auch wenn iPhone und iPad aus sind – und legt dir hier Vorgänge zur Entscheidung vor.</div><button data-a="close">Schließen</button>`);
    return;
  }
  sheet(`<h1>Hintergrund-Agent</h1><p class="mut" id="agLoad">Wird geladen …</p><button data-a="close">Schließen</button>`);
  await agentRefresh();
  const st = AGENT.status;
  if (!st) {
    sheet(`<h1>Hintergrund-Agent</h1><div class="card rec bad">${esc(AGENT.error || "Nicht erreichbar")}</div><div class="row"><button data-a="agent">Erneut versuchen</button><button data-a="close">Schließen</button></div>`);
    return;
  }
  const s = st.einstellungen;
  const aus = s.notaus || st.abgeschaltet;
  const g = st.gesundheit;
  const open = AGENT.items;
  const lv = Object.entries(st.bereiche)
    .map(([k, a]) => `<div class="row" style="align-items:center"><label for="agLv-${k}" style="flex:1;min-width:120px">${esc(a.name)}</label><select id="agLv-${k}" data-k="${k}" style="flex:2">${st.stufen.slice(0, a.max + 1).map((n, i) => `<option value="${i}"${i === s.levels[k] ? " selected" : ""}>${i} · ${esc(n)}</option>`).join("")}</select></div>`)
    .join("");
  const q = st.kontingent || {};
  const conf = AGENT.confirm;
  sheet(`<h1>Hintergrund-Agent</h1>${msg ? `<div class="card rec">${esc(msg)}</div>` : ""}${AGENT.error ? `<div class="card rec warn">Letzter Abruf fehlgeschlagen: ${esc(AGENT.error)} – angezeigt wird der zuletzt bekannte Stand.</div>` : ""}
<div class="card ${aus ? "rec bad" : ""}" id="agState"><div>Status: <b>${st.abgeschaltet ? "auf dem Server abgeschaltet" : s.notaus ? "angehalten (Not-Aus)" : "aktiv"}</b></div><div class="mut">Letzter Lauf: ${agTime(st.letzterLauf)} · läuft alle 15 Minuten, auch wenn deine Geräte aus sind</div><div class="mut">Gesundheitscheck: ${g ? (g.ok ? "✅ alles in Ordnung" : "⚠️ " + g.checks.filter((c) => !c.ok).length + " Problem(e)") + " (" + agTime(g.at) + ")" : "noch nicht gelaufen"}</div>${agentWebHtml(st.ueberwachung)}</div>
${agentEmailHtml(st.email, conf)}${agentWebseiteHtml(st.webseite)}
${conf === "notausAus" ? `<div class="card rec warn" id="agConfirm"><b>Agent wieder einschalten?</b><p>Aufgaben laufen wieder; Aktionen nur im Rahmen deiner Stufen.</p><div class="row"><button class="p" data-a="agNotaus" data-v="aus">Ja, einschalten</button><button data-a="agCancel">Abbrechen</button></div></div>` : `<button class="${s.notaus ? "p" : "danger"}" id="agNotausBtn" data-a="agNotaus" data-v="${s.notaus ? "frage" : "ein"}" style="width:100%">${s.notaus ? "Agent wieder einschalten" : "⏹ Not-Aus: alles sofort anhalten"}</button>`}
${agentKsHtml(open)}
<h2>Eingang${open.length ? " (" + open.length + ")" : ""}</h2>${open.length ? open.map(agentItemHtml).join("") : `<p class="mut" id="agEmpty">Nichts zu entscheiden.</p>`}
<div class="row"><button data-a="agRun">Gesundheitscheck jetzt ausführen</button></div>
<h2>Autonomiestufen</h2><p class="mut">0 Aus · 1 Beobachten (nur lesen) · 2 Vorbereiten (Entwürfe, keine Außenwirkung) · 3 Ausführen nach deiner Freigabe · 4 selbstständig nach Regeln (nur interne Vorgänge, nie aus externen Quellen). Auf keiner Stufe erlaubt (dauerhaft): E-Mails senden, auf Instagram veröffentlichen, Kommentare oder Nachrichten beantworten, folgen oder liken, Zahlungen, Verträge, kostenpflichtige Dienste, Änderungen an externen Konten.${st.stufenGrenze < 4 ? " Derzeit auf dem Server freigegeben: höchstens Stufe " + st.stufenGrenze + " (" + esc(st.stufen[st.stufenGrenze]) + ")." : ""}</p>${lv}
${conf && conf.startsWith("stufe:") ? `<div class="card rec warn" id="agConfirm"><b>Stufe erhöhen?</b><p>${esc(conf.slice(6))}</p><div class="row"><button class="p" data-a="agLevels" data-v="ok">Ja, übernehmen</button><button data-a="agCancel">Abbrechen</button></div></div>` : `<button data-a="agLevels">Stufen speichern</button>`}
<h2>Kontingente (kostenlos)</h2><p class="mut" id="agQuota">Heute: ${q.req || 0} Anfragen von ${(q.grenzen && q.grenzen.anfragen) || "–"} (eigene Grenze; kostenlos ${(q.grenzen && q.grenzen.kostenlos) || 100000}), ${q.writes || 0} Schreibvorgänge, ${q.runs || 0} Läufe, ${q.exec || 0} Aktionen. Der Agent hält weit vor dem kostenlosen Kontingent selbst an.</p>
<h2>Protokoll</h2><button data-a="agLog">Protokoll anzeigen</button><div id="agLogBox"></div>
${AGENT.recent.length ? `<h2>Zuletzt erledigt</h2>` + AGENT.recent.slice(0, 10).map((i) => `<div class="mut">${agTime(i.updated)} · ${esc(i.titel)} · ${esc(i.status)}${i.grund ? " (" + esc(i.grund) + ")" : ""}</div>`).join("") : ""}
<button data-a="close">Schließen</button>`);
}
/* E-Mail (ab Agent 1.2.0): Google verbinden bzw. trennen – nur das Recht „Kopfzeilen lesen“; ältere Agenten liefern kein Feld */
/* Offenlegung nach der Google API Services User Data Policy (Limited Use), ab 2.29.1; steht in jedem Zustand der E-Mail-Karte,
   also immer sichtbar, bevor „Google verbinden“ möglich ist und bevor der erste Abruf stattfindet. Nur ein Verweis, kein Abruf. */
const AG_GOOGLE_RICHTLINIE = "https://developers.google.com/terms/api-services-user-data-policy";
function agentLimitedUseHtml() {
  return `<p class="mut" id="agLimitedUse" lang="en">Vivalink Management AI's use and transfer of information received from Google APIs will adhere to the <a class="lnk" href="${AG_GOOGLE_RICHTLINIE}" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
<p class="mut" id="agLimitedUseDe">Datenschutz: Die Nutzung und Übertragung von Informationen, die Vivalink Management AI über Google-APIs erhält, entspricht dieser Google-Richtlinie einschließlich der Anforderungen zur eingeschränkten Nutzung. Gelesen werden nur Kopfzeilen (Absender, Betreff, Datum, Labels) – keine Texte, keine Anhänge. Kein Senden, Löschen oder Verändern. Keine Weitergabe an KI-Modelle, kein Training.</p>`;
}
function agentEmailHtml(e, conf) {
  if (!e) return "";
  if (!e.bereit) return `<div class="card mut" id="agMail">E-Mail: Google noch nicht eingerichtet (Zugangsdaten im Agenten fehlen, siehe Anleitung)${agentLimitedUseHtml()}</div>`;
  /* ab Agent 1.3.3: Google hat den Zugang widerrufen oder er ist abgelaufen – der Agent ruft nichts mehr ab; nur der Gründer verbindet neu */
  if (e.widerrufen)
    return `<div class="card rec bad" id="agMail"><b id="agMailWiderrufen">E-Mail: Zugang widerrufen – erneute Verbindung erforderlich</b><div class="mut">Google hat den Zugang am ${agTime(e.widerrufen)} nicht mehr anerkannt (widerrufen oder abgelaufen). Seitdem ruft der Agent keine E-Mails mehr ab und verbindet sich nicht selbst neu.${e.letzterAbruf ? " Letzter erfolgreicher Abruf: " + agTime(e.letzterAbruf) + "." : ""}</div>${agentLimitedUseHtml()}<button class="p" data-a="agGoogle" style="width:100%">Google erneut verbinden (nur Kopfzeilen lesen)</button>${
      conf === "googleAus"
        ? `<div class="card rec warn" id="agConfirm"><b>Verbindung entfernen?</b><p>Der ungültige Zugang ist bereits gelöscht; danach steht die E-Mail-Anbindung auf „nicht verbunden“.</p><div class="row"><button class="danger" data-a="agGoogleAus" data-v="ok">Ja, entfernen</button><button data-a="agCancel">Abbrechen</button></div></div>`
        : `<button data-a="agGoogleAus" style="width:100%">Verbindung entfernen</button>`
    }</div>`;
  if (!e.verbunden)
    return `<div class="card" id="agMail"><div class="mut">E-Mail: nicht verbunden. Der Agent würde nur Absender-Domain, Betreff und Datum neuer E-Mails lesen – keine Texte, kein Senden.</div>${agentLimitedUseHtml()}<button data-a="agGoogle" style="width:100%">Google verbinden (nur Kopfzeilen lesen)</button></div>`;
  // erfolgreiche Abrufe und Fehlversuche getrennt (ältere Agenten ohne „letzterFehlversuch“: bisherige Anzeige)
  const fehl = e.fehler ? `<div class="mut" id="agMailFehler">⚠️ Letzter Abrufversuch ${"letzterFehlversuch" in e ? agTime(e.letzterFehlversuch) + " " : ""}fehlgeschlagen: ${esc(e.fehler)}</div>` : "";
  return `<div class="card${e.fehler ? " rec warn" : ""}" id="agMail"><div class="mut">E-Mail: ${e.fehler ? "⚠️" : "✅"} verbunden seit ${agTime(e.seit)} · nur Kopfzeilen · letzter erfolgreicher Abruf ${e.letzterAbruf ? agTime(e.letzterAbruf) : e.fehler ? "unbekannt" : "noch keiner"}</div>${fehl}${agentLimitedUseHtml()}${
    conf === "googleAus"
      ? `<div class="card rec warn" id="agConfirm"><b>Google trennen?</b><p>Die Berechtigung wird bei Google widerrufen und der gespeicherte Zugang gelöscht; neue E-Mails werden nicht mehr eingeordnet.</p><div class="row"><button class="danger" data-a="agGoogleAus" data-v="ok">Ja, trennen</button><button data-a="agCancel">Abbrechen</button></div></div>`
      : `<button data-a="agGoogleAus" style="width:100%">Google trennen</button>`
  }</div>`;
}
/* Webseite (ab Agent 1.4.0): Adresse trägt nur der Gründer ein; tägliche, schonende Prüfung; beim Domainwechsel nur die
   Adresse ändern (Verlauf bleibt). Ältere Agenten liefern das Feld nicht – dann keine Karte. Der Agent ändert die Webseite nie. */
const AG_WEB_BEFUND = { kein_hsts: "HTTPS nicht erzwungen", kein_nosniff: "nosniff fehlt", kein_rahmenschutz: "Einbettungsschutz fehlt", keine_referrer_policy: "Referrer-Policy fehlt", keine_csp: "Content-Security-Policy fehlt", http_ohne_weiterleitung: "http ohne Umleitung auf https", gemischte_inhalte: "unverschlüsselte Inhalte" };
function agentWebseiteHtml(w) {
  if (!w) return "";
  const p = w.pruefung;
  const zeile = p
    ? `<div class="mut" id="agWebPruef">Letzte Prüfung ${agTime(p.at)}: ${p.sicherheit.length ? "🔒 " + p.sicherheit.length + " Sicherheitshinweis(e)" : "🔒 Sicherheit ok"} · ${p.defekt && p.defekt.length ? "⚠️ " + p.defekt.length + " defekte(r) Link(s)" : "🔗 " + (p.links || 0) + " Links ok"} · ${(p.inhalt || []).length + (p.technik || []).length} Verbesserungsvorschläge${p.hauptadresse ? ` · <b>Seite nennt ${esc(p.hauptadresse.host)} als Hauptadresse</b>` : ""}${p.sicherheit.length ? `<br>${p.sicherheit.map((c) => esc(AG_WEB_BEFUND[c] || c)).join(" · ")}` : ""}</div>`
    : `<div class="mut">${w.url ? "Noch nicht geprüft – die erste Prüfung folgt beim nächsten Lauf." : "Noch keine Webseite eingetragen."}</div>`;
  return `<div class="card" id="agWebseite"><b>Webseite</b>${zeile}<label class="mut" for="agWebUrl">Adresse (nur https; beim Domainwechsel hier ändern – Verlauf bleibt erhalten)</label><input id="agWebUrl" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…" value="${esc(w.url || "")}"><button data-a="agWebseite" style="width:100%">Adresse speichern</button><div class="mut">Täglich schonend geprüft: Erreichbarkeit, Ladezeit, Sicherheits-Kopfzeilen, Links, Inhalt. Der Agent ändert weder Webseite noch Domain oder DNS.</div></div>`;
}
/* Erreichbarkeit von Webseite und Kunden-App (ab Agent 1.2.0; ältere Agenten liefern das Feld nicht) */
function agentWebHtml(u) {
  if (u === undefined) return "";
  if (!u) return `<div class="mut" id="agWeb">Webseite und Kunden-App: Überwachung nicht eingerichtet</div>`;
  // Art der Störung (Agent 1.2.0+, ältere Agenten liefern sie nicht – dann wie bisher)
  const ART = { https: "HTTPS/Zertifikat", dns: "DNS", zeit: "Zeitüberschreitung", server: "Serverfehler", seite: "Seite fehlt", netz: "Verbindung" };
  const z = (u.ziele || []).map(
    (x) =>
      esc(x.name) +
      (x.anbieter ? " (" + esc(x.anbieter) + ")" : "") +
      " " +
      (x.ok === null || x.ok === undefined ? "– noch nicht geprüft" : x.ok ? (x.langsam ? "🐢" : "✅") + (x.ms != null ? " " + x.ms + " ms" : "") + (x.umgeleitet ? " · ⚠️ fremde Weiterleitung" : "") : "⚠️ nicht erreichbar" + (x.fails > 1 ? " (" + x.fails + "× in Folge)" : "") + (ART[x.art] ? " – " + ART[x.art] : "")) +
      (x.geaendert ? " · zuletzt geändert " + agTime(x.geaendert) : "")
  );
  return `<div class="mut" id="agWeb">Erreichbarkeit (alle 3 Std.): ${z.join(" · ") || "–"}${u.at ? " (" + agTime(u.at) + ")" : ""}</div>`;
}
async function agentAction(a, id, b) {
  if (a === "agent") return agentSheet();
  if (a === "agCancel") return (AGENT.confirm = null), agentSheet();
  if (a === "agKs") {
    // Antwortgerüst in das Entwurfsfenster übernehmen; Nachrichtentext fügt der Gründer selbst aus Gmail ein (der Agent hat ihn nicht)
    const it = AGENT.items.find((x) => x.id === id);
    const k = agKategorie(it);
    if (!k || typeof mailSheet !== "function") return agentSheet("Für diesen Vorgang gibt es kein Antwortgerüst");
    mailReset();
    MAIL.ziel = KS_GERUESTE[k].map((x) => "- " + x).join("\n");
    MAIL.ks = KS_TITEL[k];
    return mailSheet();
  }
  try {
    if (a === "agDo") {
      const it = AGENT.items.find((x) => x.id === id);
      if (!it) return agentSheet("Vorgang nicht mehr vorhanden");
      const r = await act("agent.decide", "gruender", () => agentCall("entscheiden", { id, entscheidung: b.dataset.v, hash: it.hash }));
      toast(r.status === "freigegeben" ? "Freigegeben – wird beim nächsten Lauf ausgeführt" : r.status === "erledigt" ? "Erledigt" : r.status === "abgelehnt" ? "Abgelehnt" : "Auf später verschoben");
      return agentSheet();
    }
    if (a === "agNotaus") {
      if (b.dataset.v === "frage") return (AGENT.confirm = "notausAus"), agentSheet();
      const cur = await agentCall("einstellungen");
      const on = b.dataset.v === "ein";
      await act("agent.notaus", "gruender", () => agentCall("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, notaus: on } }));
      AGENT.confirm = null;
      toast(on ? "Not-Aus: Agent angehalten" : "Agent wieder eingeschaltet");
      return agentSheet();
    }
    if (a === "agWebseite") {
      const url = String(($("#agWebUrl") || {}).value || "").trim();
      const cur = await agentCall("einstellungen");
      await act("agent.webseite", "gruender", () => agentCall("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, webseite: url || null } }));
      return agentSheet(url ? "Webseite gespeichert – Prüfung beim nächsten Lauf" : "Webseite entfernt – keine Prüfung mehr");
    }
    if (a === "agLevels") {
      const cur = await agentCall("einstellungen");
      const levels = { ...cur.einstellungen.levels };
      const up = [];
      for (const k of Object.keys(levels)) {
        const el = $("#agLv-" + k);
        if (!el) continue;
        const v = Number(el.value);
        if (v >= 3 && v > levels[k]) up.push((AGENT.status.bereiche[k] || {}).name + " → " + v + " (" + AGENT.status.stufen[v] + ")");
        levels[k] = v;
      }
      // Erhöhen auf „Ausführen“ oder „Selbstständig“ nur nach Bestätigung (Schutz vor versehentlicher Änderung)
      if (up.length && b.dataset.v !== "ok") {
        AGENT.confirm = "stufe:" + up.join(", ");
        AGENT.pending = levels;
        return agentSheet();
      }
      const neu = { ...cur.einstellungen, levels: b.dataset.v === "ok" && AGENT.pending ? AGENT.pending : levels };
      await act("agent.levels", "gruender", () => agentCall("einstellungen", { ver: cur.ver, neu }));
      AGENT.confirm = null;
      AGENT.pending = null;
      toast("Stufen gespeichert");
      return agentSheet();
    }
    if (a === "agRun") {
      toast("Gesundheitscheck läuft …");
      const r = await agentCall("ausfuehren", { job: "gesundheit" }).catch((e) => {
        if (e.status === 409 && e.j && e.j.why === "läuft bereits") return { laeuft: true };
        throw e;
      });
      if (r.laeuft) return agentSheet("Der Agent arbeitet gerade (zeitgesteuerter Lauf) – bitte in einer Minute erneut versuchen.");
      const j = (r.jobs || []).find((x) => x.name === "gesundheit");
      return agentSheet("Gesundheitscheck: " + ((j && j.text) || "ausgeführt"));
    }
    if (a === "agGoogle") {
      const r = await act("agent.google", "gruender", () => agentCall("google/start"));
      const url = String((r && r.url) || "");
      // nur die Zustimmungsseite von Google öffnen – nie eine andere Adresse aus der Antwort
      if (!url.startsWith("https://accounts.google.com/o/oauth2/v2/auth?")) return agentSheet("Unerwartete Antwort des Agenten – nichts geöffnet");
      const w = window.open(url, "_blank"); // „noopener“ würde immer null liefern – daher Verbindung danach trennen
      if (w) w.opener = null;
      else location.assign(url);
      return agentSheet("Google-Anmeldung geöffnet. Nach der Zustimmung hierher zurückkehren; der Status aktualisiert sich.");
    }
    if (a === "agGoogleAus") {
      if (b.dataset.v !== "ok") return (AGENT.confirm = "googleAus"), agentSheet();
      const r = await act("agent.google", "gruender", () => agentCall("google/trennen"));
      AGENT.confirm = null;
      return agentSheet(!r || !r.getrennt ? "Es war kein Zugang gespeichert." : r.widerrufen ? "Google getrennt – Berechtigung bei Google widerrufen und gespeicherter Zugang gelöscht." : "Gespeicherter Zugang gelöscht, aber der Widerruf bei Google wurde nicht bestätigt. " + (r.hinweis || ""));
    }
    if (a === "agLog") {
      const r = await agentCall("protokoll", { max: 60 });
      const box = $("#agLogBox");
      if (box) box.innerHTML = (r.eintraege || []).map((e) => `<div class="mut" style="font-size:13px">${agTime(e.at)} · ${esc(e.art)} · ${esc(e.was || "")}${e.ergebnis ? " · " + esc(e.ergebnis) : ""}${e.grund ? " (" + esc(e.grund) + ")" : ""}${e.wer ? " · " + esc(e.wer) : ""}</div>`).join("") || '<p class="mut">Noch keine Einträge.</p>';
      return;
    }
  } catch (err) {
    AGENT.confirm = null;
    return agentSheet(err.status === 409 ? "Inzwischen geändert – bitte erneut ansehen" : err.message);
  }
}
/* Start und regelmäßig, solange die App offen ist */
if (agentUrl()) {
  setTimeout(() => agentRefresh().then(() => typeof render === "function" && tab === "home" && render()).catch(() => {}), 2500);
  setInterval(() => document.visibilityState === "visible" && agentRefresh().catch(() => {}), 5 * 60e3);
}
