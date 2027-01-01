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
/* ab 2.42.0: nie zwei Übertragungen gleichzeitig (doppeltes Tippen, automatische Erneuerung während der Freigabe) –
   eine laufende Übertragung wird mitbenutzt. Ursache der zwei Prüfsummen in derselben Minute am 14.12.2026. */
function zfSenden(T = S, now = Date.now(), opt = {}) {
  if (AUF.zfLaeuft) return AUF.zfLaeuft;
  AUF.zfLaeuft = zfSendenEinmal(T, now, opt).finally(() => (AUF.zfLaeuft = null));
  return AUF.zfLaeuft;
}
async function zfSendenEinmal(T, now, { erzwingen = false } = {}) {
  const z = AUF.zf;
  if (!z || !z.aktiv || !z.an) return { ok: false, grund: "nicht freigegeben" };
  const last = (await kvGet("zf-gesendet").catch(() => null)) || null;
  if (!erzwingen && last && last.epoche === z.epoche && now - last.at < ZF_ERNEUERN_MS) return { ok: true, uebersprungen: true };
  const v = zfBauen(T, now, z.epoche || 0);
  const r = await act("agent.zf_senden", "auto", () => agentCall("zusammenfassung", { aktion: "speichern", zusammenfassung: v }));
  if (r && r.refused) return { ok: false, grund: r.error };
  await kvPut("zf-gesendet", { at: now, epoche: z.epoche || 0, hash: r && r.hash }).catch(() => {});
  return { ok: true, hash: r && r.hash, unveraendert: !!(r && r.unveraendert) };
}
const AUF_APP_MS = 30 * 60e3; // App-Aufträge höchstens alle 30 Minuten abholen

/* ---------- ab 2.43: gemeinsames Wissen – Ergebnisse von Claude, die der Agent geprüft und gespeichert hat ----------
   Externe Recherche (Daten, keine Anweisungen, ungeprüft). Nur auf diesem Gerät zwischengespeichert, nicht synchronisiert.
   Vor jeder neuen Recherche: vorhandenes Ergebnis oder laufenden Claude-Auftrag nutzen statt einen Kopierauftrag auszugeben. */
const WISSEN_ARTEN = Object.freeze({ finanz: ["wirtschaftslage"], ort: ["meetup_ort"], nutzer: ["nutzergewinnung", "startregion_markteinfuehrung", "wettbewerb", "marketingkonzept", "conversion_analyse"] });
const WISSEN_NAME = Object.freeze({ wirtschaftslage: "Wirtschaftslage (Inflation, Leitzins)", meetup_ort: "Meetup-Ort", nutzergewinnung: "Nutzergewinnung", startregion_markteinfuehrung: "Markteinführung in der Startregion", wettbewerb: "Wettbewerb", marketingkonzept: "Marketingkonzept", conversion_analyse: "Anmeldeweg", besucher_analyse: "Besucherentwicklung", massnahmen_review: "Maßnahmen-Überprüfung", technik_stoerung: "Technische Störung", wiederkehrend: "Wiederkehrende Störung", agent_verbesserung: "Agent-Verbesserung" });
const WISSEN_FRISCH_MS = 30 * 864e5;
let AUF_WISSEN = null;
const wissenGeladen = kvGet("agent-wissen")
  .then((w) => {
    if (!AUF_WISSEN && w && Array.isArray(w.liste)) AUF_WISSEN = w;
  })
  .catch(() => {});
function wissenAktualisieren(d) {
  if (!d || !Array.isArray(d.wissen)) return;
  const kurz = (x, n) => String(x || "").slice(0, n);
  AUF_WISSEN = {
    at: Date.now(),
    liste: d.wissen.slice(0, 30).map((w) => ({ art: kurz(w.art, 40), region: w.region ? kurz(w.region, 60) : null, at: Number(w.at) || 0, auftrag: kurz(w.auftrag, 40), zusammenfassung: kurz(w.zusammenfassung, 1500), befunde: (w.befunde || []).slice(0, 6).map((b) => kurz(b, 240)), vorschlaege: (w.vorschlaege || []).slice(0, 5).map((v) => ({ titel: kurz(v && v.titel, 120), begruendung: kurz(v && v.begruendung, 240) })), quellen: (w.quellen || []).filter((q) => /^https:\/\//.test(q)).slice(0, 10), quelle: w.quelle === "recherche" ? "recherche" : "claude", ...wissenLuecken(w) })),
    laufend: (d.offen || []).filter((a) => a.ausfuehrer === "claude" && a.claude && a.claude.art).map((a) => ({ art: a.claude.art, id: String(a.id).slice(0, 8), statusName: a.statusName || a.status, created: a.created })),
  };
  kvPut("agent-wissen", AUF_WISSEN).catch(() => {});
}
/* ab 2.50 (Agent 1.15.0): vorübergehend ausgefallene Quellen der eigenen Recherche – nur bekannte Kennungen übernehmen */
const WISSEN_QUELLEN = { osm: "OpenStreetMap", wikidata: "Wikidata", eurostat: "Eurostat", ezb: "EZB" };
function wissenLuecken(w) {
  const nur = (x) => (Array.isArray(x) ? x.filter((q) => WISSEN_QUELLEN[q]).slice(0, 4) : []);
  const o = {};
  if (nur(w && w.unvollstaendig).length) o.unvollstaendig = nur(w.unvollstaendig);
  if (nur(w && w.dauerhaftOhne).length) o.dauerhaftOhne = nur(w.dauerhaftOhne);
  return o;
}
function wissenLueckeText(w) {
  const n = (L) => L.map((q) => WISSEN_QUELLEN[q]).join(", ");
  if (w && (w.unvollstaendig || []).length) return "Unvollständig: " + n(w.unvollstaendig) + " war vorübergehend nicht erreichbar – der Agent holt das automatisch nach (ohne neuen KI-Aufruf).";
  if (w && (w.dauerhaftOhne || []).length) return "Ohne " + n(w.dauerhaftOhne) + ": die Quelle war auch nach 3 Versuchen nicht erreichbar.";
  return "";
}
function wissenHerkunft(w) {
  return w && w.quelle === "recherche" ? "Eigene Datenrecherche" : "Recherche von Claude";
}
function wissenFuer(art, now = Date.now()) {
  const arten = WISSEN_ARTEN[art] || [art];
  const W = AUF_WISSEN || {};
  return { ergebnisse: (W.liste || []).filter((w) => arten.includes(w.art)).map((w) => ({ ...w, frisch: now - w.at <= WISSEN_FRISCH_MS })).sort((a, b) => b.at - a.at), laufend: (W.laufend || []).filter((l) => arten.includes(l.art)) };
}
/* Chat-Blöcke: vorhandene Recherche zuerst; sonst laufender Auftrag; sonst ehrlich, dass nichts vorliegt (null) */
function wissenBloecke(art, now = Date.now()) {
  const w = wissenFuer(art, now);
  const B = [];
  const dt = (t) => new Date(t).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  for (const e of w.ergebnisse.slice(0, 2)) {
    B.push({ k: "h", t: wissenHerkunft(e) + ": " + (WISSEN_NAME[e.art] || e.art) + (e.region ? " (" + e.region + ")" : "") });
    if (wissenLueckeText(e)) B.push({ k: "hinweis", t: wissenLueckeText(e) });
    // externe, ungeprüfte Recherche – nie als „Fakt“ markieren
    B.push({ k: "hinweis", t: "Stand " + dt(e.at) + (e.frisch ? "" : " – älter als 30 Tage, ggf. veraltet") + " · externe Recherche, ungeprüft, keine bestätigten Fakten: " + e.zusammenfassung.slice(0, 600) });
    if (e.befunde.length) B.push({ k: "hinweis", t: "Befunde (extern, ungeprüft): " + e.befunde.slice(0, 4).join(" · ") });
    if (e.vorschlaege.length) B.push({ k: "empfehlung", t: "Vorschläge von Claude (keine Aktionen): " + e.vorschlaege.slice(0, 3).map((v) => v.titel).join(" · ") });
    B.push({ k: "hinweis", t: e.quellen.length ? "Quellen (" + e.quellen.length + "): " + e.quellen.slice(0, 3).join(", ") : "Ohne Quellenangabe – nur als Hinweis nutzen." });
  }
  if (!w.ergebnisse.some((e) => e.frisch) && w.laufend.length) {
    const l = w.laufend[0];
    B.push({ k: "hinweis", t: "Claude recherchiert bereits (" + (WISSEN_NAME[l.art] || l.art) + ", Auftrag " + l.id + ": " + l.statusName + "). Das Ergebnis holt die geplante Claude-Aufgabe ab; ein neuer Auftrag ist nicht nötig." });
  }
  return B.length ? B : null;
}
/* Rechercheauftrag zum Kopieren nur, wenn weder ein Ergebnis noch ein laufender Auftrag vorliegt */
function rechercheOderWissen(art, T = S, now = Date.now()) {
  const B = wissenBloecke(art, now);
  if (B) return B;
  // ab 2.66: Ortsrecherche übernimmt der Agent selbst, wenn alle Voraussetzungen erfüllt sind (js/arbeit.js) – kein Kopierauftrag
  if (art === "ort" && typeof apEigeneOrtsrecherche === "function" && apEigeneOrtsrecherche(T)) return [{ k: "hinweis", t: "Noch kein Ergebnis. Die Recherche geeigneter Meetup-Orte übernimmt der Hintergrund-Agent selbst (eigene Datenrecherche, nur öffentliche Quellen, Suchbegriff nur die Startregion) – du musst nichts tun." }];
  return [
    { k: "hinweis", t: "Noch keine Recherche von Claude vorhanden und keine beauftragt. Der Hintergrund-Agent vergibt solche Recherchen selbst an Claude (geplante Aufgabe), sobald er den Befund in der freigegebenen Zusammenfassung erkennt. Nur falls du nicht warten willst – zum Kopieren:" },
    { k: "vorlage", t: spRecherche(art, T) },
  ];
}

/* Übersicht und Zusammenfassungs-Status laden (beim Öffnen des Agenten) */
async function auftraegeLaden() {
  if (!agentUrl()) return null;
  try {
    const [d, z] = await Promise.all([agentCall("auftraege", { aktion: "liste" }), agentCall("zusammenfassung", { aktion: "status" }).catch(() => null)]);
    AUF = { ...AUF, daten: d, zf: z, at: Date.now(), fehler: null };
    wissenAktualisieren(d); // ab 2.43: gemeinsames Wissen für Chat und Vorlagen
    if (AUF.pushAn == null) AUF.pushAn = !!(await kvGet("push-an").catch(() => false));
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
    // ab 2.46 (§23): bei Not-Aus gar nicht erst abholen – die Aufträge bleiben beim Agenten und laufen später
    if (typeof laufNotaus === "function" && laufNotaus()) return 0;
    const r = await act("agent.auftrag_app", "auto", () => agentCall("auftraege", { aktion: "app_holen" }));
    const gesehen = new Set();
    for (const a of (r && r.auftraege) || []) {
      let e;
      try {
        const p = auftragAppPruefen(a, gesehen, now);
        e = p ? { ok: false, art: a.art, anzahl: 0 } : auftragAppSchritt(a, T);
        if (p && typeof logEvent === "function") logEvent("warn", "auftrag.app", "Auftrag " + String(a.id).slice(0, 8) + " (" + a.art + ") nicht ausgeführt: " + p);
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
/* ab 2.46 (§23): Sicherheitsprüfung vor jedem geräteabhängigen Auftrag – veraltet (älter als 7 Tage: Lage hat sich
   vermutlich geändert, nie blind ausführen), unbekannte Art, Doppelung im selben Abruf. Liefert den Grund oder "". */
const AUF_APP_ARTEN = ["appstore_live", "ueberfaellige_aufgaben", "claude_ergebnis", "integrationstest", "planungsluecke"];
const AUF_APP_MAX_ALTER = 7 * 864e5;
function auftragAppPruefen(a, gesehen = new Set(), now = Date.now()) {
  if (!a || !AUF_APP_ARTEN.includes(a.art)) return "unbekannte Auftragsart";
  if (Number(a.created) > 0 && now - Number(a.created) > AUF_APP_MAX_ALTER) return "veraltet (älter als 7 Tage) – Lage zuerst neu prüfen";
  const k = a.art + ":" + JSON.stringify(a.kontext || {});
  if (gesehen.has(k)) return "doppelt im selben Abruf";
  gesehen.add(k);
  return "";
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
  // ab 2.68 / Agent 1.23.0: Planungslücke, bei geschlossener App erkannt. Die App prüft beim Öffnen, wie viele offene
  // Arbeitspakete ein eigenständiges Ergebnis liefern (bearbeitet werden sie im Management-Lauf bzw. per Tipp) – keine
  // Datenänderung, Titel verlassen das Gerät nicht.
  if (art === "planungsluecke") {
    let n = 0;
    try {
      for (const p of typeof arbeitspakete === "function" ? arbeitspakete(T) : []) {
        if (p.status !== "offen") continue;
        const E = typeof apErgebnisVoll === "function" ? apErgebnisVoll(p, T) : null;
        if (E && apQualitaet(p, E).stufe === "ergebnis") n++;
      }
    } catch (e) {
      return { ok: false, art };
    }
    return { ok: true, art, anzahl: n };
  }
  if (art === "claude_ergebnis") return { ok: true, art, anzahl: 0 }; // Ergebnisse kommen über das Postfach (taskFetch)
  if (art === "integrationstest") return { ok: true, art, anzahl: 0 }; // ab 2.42: gekennzeichneter Testauftrag – App bestätigt nur den Empfang, ändert keine Daten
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
  // ab 2.44: überholte Integrationstests sind weder offen noch erfolgreich
  const name = a.pruefung && a.pruefung.art === "ueberholt" ? "überholt" : a.statusName || a.status;
  return `<details class="card agauf" data-id="${esc(a.id)}"><summary><span class="chip ${ton}">${esc(name)}</span> ${esc(a.titel)}</summary>
<div class="mut" style="font-size:13px">${esc(a.ausfuehrer)} · ${esc(a.dringlichkeit || "")} · angelegt ${agTime(a.created)}${a.versuche ? " · Versuche " + a.versuche : ""}</div>${stufen}${plan}${nachweis}${pr}
${offen ? `<button class="s" data-a="agAufStop" data-id="${esc(a.id)}">Auftrag abbrechen</button>` : ""}</details>`;
}
/* ab 2.46: „heute 2/6“ war missverständlich. Zähler = KI-Anfragen, die der Hintergrund-Agent heute gestellt hat (Versuche,
   auch fehlgeschlagene); Nenner = sein eigenes Tageslimit (6) – kein bezahltes Kontingent, keine Prüfungen, keine Erfolge.
   Erfolgreiche Antworten zählt der Agent ab 1.11.0 getrennt (heuteOk); fehlt der Wert (ältere Version), steht „unbekannt“. */
function kiHeuteText(ki) {
  const max = ki.maxJeTag || 6,
    n = Number(ki.heute) || 0;
  const ok = ki.heuteOk == null ? "unbekannt" : String(ki.heuteOk);
  return "Heute " + n + " von höchstens " + max + " KI-Anfragen des Agenten gestellt (eigenes Tageslimit, kein bezahltes Kontingent) · davon erfolgreich: " + ok + (ki.heuteOk != null ? " · fehlgeschlagen: " + Math.max(0, n - ki.heuteOk) : "") + (n >= max ? " · Limit für heute erreicht, weitere Anfragen ab Mitternacht (UTC)" : "");
}
/* ab 2.41.1: Nachweis, dass KI-Gegenstelle, Claude und App tatsächlich mit dem Agenten zusammenarbeiten */
function zusammenarbeitHtml(z) {
  if (!z) return "";
  const t = (x) => (x ? agTime(x) : "noch nie");
  const ki = z.ki || {};
  // ab 2.43: der jüngste Versuch zählt – ein späterer Fehler wird nicht von einem älteren Erfolg verdeckt
  const kiFehl = ki.letzter && ki.letzter.ok === false && (!ki.letzterOk || ki.letzter.at > ki.letzterOk.at);
  const kiOk = ki.letzterOk ? "zuletzt erfolgreich " + t(ki.letzterOk.at) + (ki.letzterOk.version ? " (Version " + ki.letzterOk.version + ")" : "") : "";
  const kiTxt = kiFehl ? "zuletzt versucht " + t(ki.letzter.at) + " – " + (ki.letzter.text || "nicht erreichbar") + (ki.letzter.status ? " (HTTP " + ki.letzter.status + ")" : "") + (kiOk ? "; " + kiOk : "") : kiOk || (ki.letzter ? "zuletzt versucht " + t(ki.letzter.at) : "noch nicht genutzt");
  const cl = z.claude || {};
  const app = z.app || {};
  return `<div id="agZusammenarbeit"><div class="mut" style="font-size:13px">Zusammenarbeit</div>
<div class="kv"><span>KI-Gegenstelle</span><b>${esc(kiTxt)}</b></div>${ki.heute != null ? `<div class="mut" style="font-size:13px" id="agKiHeute">${esc(kiHeuteText(ki))}</div>` : ""}
<div class="kv"><span>Claude-Sitzung</span><b>${esc(t(cl.letzteSitzung && cl.letzteSitzung.at ? cl.letzteSitzung.at : cl.letzteSitzung))}${cl.abgeholtHeute ? " · heute " + esc(String(cl.abgeholtHeute)) + " Auftrag/Aufträge" : ""}</b></div>
<div class="kv"><span>App-Abruf</span><b>${esc(t(app.letzterAbruf && app.letzterAbruf.at ? app.letzterAbruf.at : app.letzterAbruf))}</b></div></div>`;
}
/* ab 2.42.0: objektive Autonomiekennzahlen (Stufen getrennt, Routine gering gewichtet, Tests getrennt; Geschäftserfolg extra) */
/* ab 2.45: Arbeit, die dem Gründer abgenommen wurde – App (Kategorie-Freigaben, Belege, Routine) und Agent zusammen, klar getrennt
   nach Art. Zeitersparnis nur als transparente Schätzung je Art (Minuten je Vorgang, offen ausgewiesen). Tests, Routine und
   Synchronisierung sind keine Geschäftswirkung; 0 Kunden heißt nicht 0 operative Selbstständigkeit. */
const ENTL_ART = [
  ["geschaeft", "Geschäftsarbeit ausgeführt (mit Kategorie-Freigabe)", 4],
  ["intern", "Interne Organisation (Belege, Einordnung, Fristen neu geordnet)", 3],
  ["entwurf", "Entwürfe vorbereitet", 5],
  ["recherche", "Recherche (Claude)", 30],
  ["entscheidung", "Entscheidungen vorbereitet", 20],
  ["delegiert", "An Claude delegiert", 0],
  ["selbst", "Vom Agenten selbst erkannt und erledigt", 5],
  ["routine", "Technische Routine (Sicherung, Abgleich, Lagebild)", 0],
  ["test", "Tests (kein Geschäftsnutzen)", 0],
  ["uebersprungen", "Übersprungen / fehlende Freigabe", 0],
  ["fehler", "Fehlgeschlagen", 0],
  ["wirkung", "Nachgewiesene Wirkung", 0],
];
function entlastung(au, tage = 7, now = Date.now()) {
  const Z = Object.fromEntries(ENTL_ART.map(([k]) => [k, 0]));
  const seit = now - tage * 864e5;
  for (const a of (typeof ACTIONS !== "undefined" && Array.isArray(ACTIONS) ? ACTIONS : []).filter((x) => x.at >= seit)) {
    if (!a.ok) {
      Z[/abgelehnt/.test(a.detail || "") ? "uebersprungen" : "fehler"]++;
      continue;
    }
    // ab 2.46: Fristen neu ordnen ist interne Organisation, keine erledigte Geschäftsarbeit (Verschieben ≠ Erledigen)
    if (a.name === "kat.fristen" || String(a.grant || "") === "kat.fristen") Z.intern++;
    else if (/^kat\./.test(a.name) || (a.grant && /^kat\./.test(String(a.grant)))) Z.geschaeft++;
    else if (a.name === "fin.entwurf" || a.name === "repair.auto") Z.intern++;
    else if (a.name === "chat.drafts" || a.name === "studio.check") Z.entwurf++;
    else if (/^(snapshot|sync|kpi|task\.fetch|repair\.technik|agent\.zf_senden|lauf\.run)/.test(a.name)) Z.routine++;
  }
  const t = (au && au.tage7) || null;
  if (t) {
    Z.selbst += t.selbstErledigt || 0;
    Z.routine += t.routineErledigt || 0;
    Z.recherche += t.claudeErfolgreich || 0;
    Z.delegiert += t.claudeDelegiert || 0;
    Z.entscheidung += (t.stufen && t.stufen.vorbereitung) || 0;
    Z.uebersprungen += t.uebersprungen || 0;
    Z.fehler += t.fehlgeschlagen || 0;
    Z.test += Object.values(t.test || {}).reduce((x, y) => x + (Number(y) || 0), 0);
    Z.wirkung += (t.stufen && t.stufen.belegteWirkung) || 0;
  }
  const min = ENTL_ART.reduce((x, [k, , m]) => x + Z[k] * m, 0);
  return { Z, min, tage };
}
function entlastungHtml(au) {
  const E = entlastung(au);
  const z = ENTL_ART.filter(([k]) => E.Z[k]).map(([k, n, m]) => `<div class="kv" data-entl="${k}"><span class="lbl">${n}${m ? `<span class="mut"> · je ~${m} Min.</span>` : ""}</span><b class="zahl">${E.Z[k]}</b></div>`).join("");
  return `<details class="card agd" id="agEntlastung"><summary><b>Dir abgenommen (${E.tage} Tage)</b> <span class="mut">· ${E.min ? "geschätzt ~" + (E.min >= 90 ? Math.round(E.min / 6) / 10 + " Std." : E.min + " Min.") : "noch keine messbare Entlastung"}</span></summary>${z || '<p class="mut">Noch nichts erfasst.</p>'}<div class="mut" style="font-size:13px">Schätzung: Anzahl × typische Minuten je Vorgang (oben angegeben); Routine, Tests und Synchronisierung zählen nicht als Zeitersparnis. Geschäftlicher Erfolg wird getrennt bewertet – 0 Kunden heißt nicht 0 Selbstständigkeit, und Tests sind kein Geschäftserfolg.</div></details>`;
}
function autonomieHtml(au) {
  if (!au || !au.tage7) return "";
  const a = au.tage7,
    s = a.stufen || {};
  const g = au.geschaeft || {};
  const test = a.test && Object.keys(a.test).length ? Object.values(a.test).reduce((x, y) => x + y, 0) : 0;
  const z = (k, v) => `<div class="kv"><span class="lbl">${k}</span><b class="zahl">${esc(String(v ?? 0))}</b></div>`;
  return `<details class="card agd" id="agAutonomie"><summary><b>Selbstständigkeit (7 Tage)</b> <span class="mut">· ${esc(String((s.ausfuehrung || 0) + (s.belegteWirkung || 0)))} erledigt</span></summary>
${z("selbst erkannt", a.selbstErkannt)}${z("selbst erledigt (ohne Routine)", a.selbstErledigt)}${z("Routine (Lagebild, Prüfungen)", a.routineErledigt)}${z("an Claude verteilt / erfolgreich", (a.claudeDelegiert || 0) + " / " + (a.claudeErfolgreich || 0))}${z("bei geschlossener App erledigt", a.beiGeraetAus)}${z("Doppelungen vermieden", a.dublettenVermieden)}${z("Recherche wiederverwendet", a.wiederverwendet)}${z("übersprungen (kein Erfolg)", a.uebersprungen)}${z("fehlgeschlagen/abgebrochen", a.fehlgeschlagen)}${z("deine Eingriffe", a.manuell)}
<div class="mut" style="font-size:13px">Stufen: Analyse ${esc(String(s.analyse || 0))} · Vorbereitung ${esc(String(s.vorbereitung || 0))} · Ausführung ${esc(String(s.ausfuehrung || 0))} · belegte Wirkung ${esc(String(s.belegteWirkung || 0))}${test ? " · Testaufträge getrennt: " + esc(String(test)) : ""}${a.test && a.test.veraltet ? " (davon überholt: " + esc(String(a.test.veraltet)) + ")" : ""}</div>
<div class="mut" style="font-size:13px">Geschäftlich (getrennt): ${esc(g.text || "unbekannt")}</div></details>`;
}
/* ab 2.48.0: 7-Tage-Messung im Echtbetrieb (Agent 1.13.0) – echt, Routine und Simulation strikt getrennt; keine Hochrechnung.
   Nur echte Arbeit zählt oben; Routine und Simulation stehen klein darunter und fließen nirgends ein. */
function messungHtml(m) {
  if (!m) return "";
  if (!m.laeuft) return `<details class="card agd" id="agMessung"><summary><b>Messung Echtbetrieb</b> <span class="mut">· noch nicht gestartet</span></summary><p class="mut" style="font-size:13px">${esc(m.hinweis || "Beginnt mit dem ersten Lauf des Hintergrund-Agenten ab 1.13.0.")}</p></details>`;
  const e = m.echt || {},
    n = (v) => esc(String(v ?? 0));
  const z = (k, v) => `<div class="kv"><span class="lbl">${k}</span><b class="zahl">${n(v)}</b></div>`;
  const liste = (o) => Object.entries(o || {}).map(([k, v]) => esc(k.replace(/_/g, " ")) + " " + n(v)).join(" · ");
  const summe = (o) => Object.values(o || {}).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0);
  return `<details class="card agd" id="agMessung"><summary><b>Messung Echtbetrieb</b> <span class="mut">· Tag ${n(m.tag)} von 7${m.abgeschlossen ? " (abgeschlossen)" : ""}</span></summary>
${z("selbstständig erledigt", e.selbstErledigt)}${z("KI-Analysen erfolgreich / fehlgeschlagen", n(e.kiAnalysenOk) + " / " + n(e.kiAnalysenFehl))}${z("Rückgriffe auf Claude", e.claudeRueckgriffe)}${z("Störungen selbst behoben (Wirkung belegt)", e.stoerungenSelbstBehoben)}${z("serverseitige Reparaturversuche", e.serverReparaturen)}${z("Codekorrekturen vorbereitet / gescheitert", n(e.korrekturenVorbereitet) + " / " + n(e.korrekturenFehlgeschlagen))}${z("Maßnahmen mit belegter Wirkung", e.wirkungBelegt)}${z("deine Eingriffe", e.eingriffe)}${z("KI-Verbrauch (Neuronen, kostenloses Kontingent)", e.kiNeurons)}${z("GitHub-Actions-Minuten", e.actionsMinuten)}
${Object.keys(e.claudeGruende || {}).length ? `<div class="mut" style="font-size:13px">Gründe für Claude: ${liste(e.claudeGruende)}</div>` : ""}${Object.keys(e.kiFehlerKlassen || {}).length ? `<div class="mut" style="font-size:13px">KI-Fehler: ${liste(e.kiFehlerKlassen)}</div>` : ""}
<div class="mut" style="font-size:13px">Getrennt und nicht mitgezählt: Routine ${n(summe(m.routine))} · Simulation/Prüfaufrufe ${n(summe(m.simuliert))}. Beginn ${esc(m.beginn || "")}. Vorbereitete Codekorrekturen gelten erst nach deiner Übernahme als behoben.</div>${messungAuswertungHtml(m.auswertung)}${messungSichtenHtml(m)}${messungFortlaufendHtml(m.fortlaufend)}${MESS_ABGRENZUNG_HTML}<div class="row" style="margin-top:6px"><button class="s" data-a="messKopieren">Messbericht kopieren</button><span class="mut" style="font-size:13px">nur Zählerwerte, ohne Inhalte</span></div></details>`;
}
/* ab 2.60: kopierbarer Messbericht – nur Zählerwerte und feste Kategorienamen (keine Titel, Texte, Adressen oder Beträge),
   damit er ohne Schwärzung weitergegeben werden kann. Was der Agent nicht getrennt zählt, steht als „nicht getrennt erfasst“. */
const MESS_BERICHT = [
  ["technische Routine", (m, e, sum) => sum(m.routine)],
  ["künstliche Tests und Prüfaufrufe (nicht mitgezählt)", (m, e, sum) => sum(m.simuliert)],
  ["selbstständige KI-Analysen (erfolgreich / fehlgeschlagen)", (m, e) => (e.kiAnalysenOk ?? "?") + " / " + (e.kiAnalysenFehl ?? "?")],
  ["vorbereitete Arbeiten (Codekorrekturen; nicht übernommen = nicht erledigt)", (m, e) => e.korrekturenVorbereitet],
  ["abgeschlossene Geschäftsaufgaben", () => null],
  ["selbst abgeschlossen (technisch und geschäftlich zusammen)", (m, e) => e.selbstErledigt],
  ["selbst gelöste Probleme (Wirkung belegt)", (m, e) => e.stoerungenSelbstBehoben],
  ["nachgewiesene Ergebnisse (Wirkung belegt)", (m, e) => e.wirkungBelegt],
  ["menschliche Beteiligung (deine Eingriffe)", (m, e) => e.eingriffe],
  ["Claude-Abhängigkeit (Rückgriffe)", (m, e) => e.claudeRueckgriffe],
];
function messungBericht(m, now = Date.now()) {
  if (!m || !m.laeuft) return "Messbericht: Messung noch nicht gestartet.";
  const e = m.echt || {};
  const sum = (o) => Object.values(o || {}).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0);
  const w = (v) => (v === null || v === undefined || v === "" ? "nicht getrennt erfasst" : String(v));
  const code = (o) => Object.entries(o || {}).map(([k, v]) => String(k).replace(/[^a-z0-9_]/gi, "").replace(/_/g, " ") + " " + (Number(v) || 0)).join(", ");
  const L = ["Messbericht Vivalink-KI (" + new Date(now).toISOString().slice(0, 10) + ", Tag " + (m.tag ?? "?") + " von 7" + (m.abgeschlossen ? ", abgeschlossen" : "") + ")", "Nur Zählerwerte des Hintergrund-Agenten – keine Inhalte, Namen oder Beträge.", ""];
  for (const [k, f] of MESS_BERICHT) L.push("- " + k + ": " + w(f(m, e, sum)));
  if (Object.keys(e.claudeGruende || {}).length) L.push("- Gründe für Claude: " + code(e.claudeGruende));
  if (Object.keys(e.kiFehlerKlassen || {}).length) L.push("- KI-Fehlerarten: " + code(e.kiFehlerKlassen));
  const E2 = messungEinordnung({ echt: e, routineGesamt: sum(m.routine), simuliertGesamt: sum(m.simuliert) });
  L.push("", "Einordnung: " + E2.t);
  for (const x of Array.isArray(m.fortlaufend) ? m.fortlaufend : []) {
    const f = x.echt || {};
    L.push("Woche " + String(x.woche).replace(/[^\w.-]/g, "") + (x.fertig ? "" : " (läuft)") + ": selbst abgeschlossen " + w(f.selbstErledigt) + ", KI ok/fehl " + w(f.kiAnalysenOk) + "/" + w(f.kiAnalysenFehl) + ", Claude " + w(f.claudeRueckgriffe) + ", Eingriffe " + w(f.eingriffe) + ", Wirkung belegt " + w(f.wirkungBelegt));
  }
  L.push("", "Zeitersparnis: nicht gemessen. Geschäftsaufgaben zählt der Agent nicht getrennt von technischen Vorgängen.");
  return L.join("\n");
}
/* ab 2.55: Messzeitraum eindeutig – zwei Sichten, die Messung wird nie zurückgesetzt:
   (1) 7 Kalendertage (UTC) ab dem Starttag, (2) 7 vollständige 24-Stunden-Abschnitte ab dem ersten Lauf (maßgeblich).
   Exakter Beginn aus gespeicherten Daten: Agent ab 1.18 liefert beginnAt; Agent 1.17 nur endetAm (= Beginn + 7 × 24 h). */
const MESS_KAT = [
  ["probleme", "erkannte Probleme"],
  ["massnahmen", "vorgeschlagene Maßnahmen"],
  ["vorbereitet", "vorbereitete Ergebnisse (Codekorrekturen)"],
  ["abgeschlossen", "selbstständig abgeschlossene Arbeiten (ohne Routine)"],
  ["routine", "technische Routinen"],
  ["tests", "Tests und Prüfaufrufe"],
  // ab 2.57 (Auftrag 2.57, Abschnitt 15): eigene KI und Claude-Rückgriffe als eigene Kategorien
  ["ki", "eigene KI (Analysen erfolgreich · fehlgeschlagen)"],
  ["claude", "Rückgriffe auf Claude"],
  ["eingriffe", "deine Eingriffe"],
  ["geschaetzt", "geschätzte Zeitersparnis"],
  ["gemessen", "gemessene Zeitersparnis"],
  ["wirkung", "nachgewiesene Wirkung"],
];
const MESS_ORT = "Mehr › Hintergrund-Agent › Aufträge › „Messung Echtbetrieb“ (nur auf einem Gerät mit deinem Geräteschlüssel lesbar)";
function messungBeginnAt(m) {
  if (!m || !m.laeuft) return null;
  const a = m.auswertung || {};
  const iso = m.beginnAt || a.beginnAt || (a.sichten && a.sichten.vollstaendig && a.sichten.vollstaendig.beginnAt);
  if (iso && !isNaN(Date.parse(iso))) return { at: Date.parse(iso), quelle: "gespeichert" };
  if (a.endetAm && !isNaN(Date.parse(a.endetAm))) return { at: Date.parse(a.endetAm) - 7 * 864e5, quelle: "aus dem Ende (Agent 1.17)" };
  return null;
}
/* Werte je Kategorie aus einer Summe { echt, routineGesamt, simuliertGesamt }; nicht erfasste Kategorien = null (unbekannt, nicht 0) */
function messungKategorien(w) {
  if (!w || !w.echt) return MESS_KAT.map(([k, n]) => ({ k, n, v: null }));
  const e = w.echt;
  const v = { probleme: null, massnahmen: null, vorbereitet: e.korrekturenVorbereitet ?? null, abgeschlossen: e.selbstErledigt ?? null, routine: w.routineGesamt ?? null, tests: w.simuliertGesamt ?? null, ki: e.kiAnalysenOk == null && e.kiAnalysenFehl == null ? null : (e.kiAnalysenOk || 0) + " · " + (e.kiAnalysenFehl || 0), claude: e.claudeRueckgriffe ?? null, eingriffe: e.eingriffe ?? null, geschaetzt: null, gemessen: null, wirkung: e.wirkungBelegt ?? null };
  return MESS_KAT.map(([k, n]) => ({ k, n, v: v[k] }));
}
/* Regelbasierte Einordnung: entlastend nur mit selbst abgeschlossener Arbeit oder belegter Wirkung und weniger Eingriffen
   als Erledigtem; nur Routine/Analysen = informierend; ohne Daten keine Aussage */
function messungEinordnung(w) {
  if (!w || !w.echt) return { art: "keine_aussage", t: "Keine Aussage – für diesen Zeitraum liegen (noch) keine Zahlen vor." };
  const e = w.echt;
  const erl = (e.selbstErledigt || 0) + (e.wirkungBelegt || 0);
  if (erl > 0 && (e.eingriffe || 0) < erl) return { art: "entlastend", t: "Entlastend: " + (e.selbstErledigt || 0) + " Vorgänge selbst abgeschlossen, " + (e.wirkungBelegt || 0) + " mit belegter Wirkung, bei " + (e.eingriffe || 0) + " Eingriffen von dir. Zeitersparnis ist nicht gemessen." };
  if ((e.kiAnalysenOk || 0) + (w.routineGesamt || 0) > 0) return { art: "informierend", t: "Informierend: vor allem Analysen und Routine – nützliche Hinweise, aber keine selbst abgeschlossene Arbeit, die dir Zeit nachweislich abnimmt." };
  return { art: "keine_aussage", t: "Keine Aussage – Zähler sind leer (unbekannt, nicht 0)." };
}
function messungSichtenDaten(m, now = Date.now()) {
  const b = messungBeginnAt(m);
  if (!b) return null;
  const a = m.auswertung || {},
    S2 = a.sichten || null;
  const tag0 = new Date(b.at).toISOString().slice(0, 10);
  const t0 = Date.parse(tag0 + "T00:00:00Z");
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const kal = { von: tag0, bis: iso(t0 + 6 * 864e5), endetAm: t0 + 7 * 864e5 };
  const voll = { beginnAt: b.at, endetAm: b.at + 7 * 864e5, endTag: iso(b.at + 7 * 864e5) };
  kal.fertig = now >= kal.endetAm;
  voll.fertig = now >= voll.endetAm;
  // Zahlen nur aus dem Agenten (nie hochgerechnet): ab 1.18 beide Sichten; bei 1.17 nur die Kalendersicht (Auswertung)
  if (S2 && S2.kalender && S2.kalender.echt) kal.werte = S2.kalender;
  else if (a.fertig && a.echt && a.von === kal.von) kal.werte = { echt: a.echt, routineGesamt: a.routineGesamt, simuliertGesamt: a.simuliertGesamt, tageMitDaten: a.tageMitDaten };
  if (S2 && S2.vollstaendig && S2.vollstaendig.echt) voll.werte = S2.vollstaendig;
  voll.fehltTag = voll.fertig && !voll.werte ? voll.endTag : null;
  return { beginn: b, kalender: kal, vollstaendig: voll, massgeblich: voll.fertig ? "vollstaendig" : "laufend" };
}
function messungSichtenHtml(m, now = Date.now()) {
  const D = messungSichtenDaten(m, now);
  if (!D) return "";
  const dt = (ms) => new Date(ms).toLocaleString("de-DE", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " UTC";
  const wert = (v) => (v === null || v === undefined ? '<span class="mut">unbekannt</span>' : esc(String(v)));
  const tab = (w, id) => `<div class="mess-kat" data-sicht="${id}">${messungKategorien(w).map((c) => `<div class="kv" data-kat="${c.k}"><span class="lbl">${esc(c.n)}</span><b class="zahl">${wert(c.v)}</b></div>`).join("")}</div>`;
  const sicht = (id, titel, zeitraum, s, extra) => {
    const e = s.werte ? messungEinordnung(s.werte) : null;
    return `<div class="card" data-messsicht="${id}" style="margin:6px 0"><b>${esc(titel)}${D.massgeblich === id ? " – maßgeblich" : ""}</b><div class="mut" style="font-size:13px">${esc(zeitraum)} · ${s.fertig ? "abgeschlossen" : "läuft bis " + esc(dt(s.endetAm))}</div>${s.werte ? tab(s.werte, id) + `<div class="mut" data-einordnung="${e.art}" style="font-size:13px">${esc(e.t)}</div>` : `<div class="mut" style="font-size:13px">${s.fertig ? (extra || "Zahlen für diese Sicht hat der Agent noch nicht geliefert (Agent 1.17: mit der Auswertung nach dem Ende der 7 × 24 Stunden; ab 1.18 sofort) – bis dahin unbekannt, nicht 0.") : "Zahlen erst nach dem Ende – keine vorgezogene Bewertung."}</div>`}</div>`;
  };
  return `<div id="agMessSichten"><div class="mut" style="font-size:13px"><b>Messzeitraum – zwei Sichten</b> · Beginn (erster Lauf): ${esc(dt(D.beginn.at))}${D.beginn.quelle === "gespeichert" ? "" : " (" + esc(D.beginn.quelle) + ")"}. Die Messung wird nie zurückgesetzt.</div>
${sicht("kalender", "7 Kalendertage", D.kalender.von + " bis " + D.kalender.bis + " (UTC, ganze Tage)", D.kalender)}
${sicht("vollstaendig", "7 × 24 Stunden ab dem ersten Lauf", dt(D.vollstaendig.beginnAt) + " bis " + dt(D.vollstaendig.endetAm), D.vollstaendig, D.vollstaendig.fehltTag ? "Der Endtag " + D.vollstaendig.fehltTag + " wird von Agent 1.17 nicht mitgeliefert – Zahlen dieser Sicht erst mit Agent 1.18 (bis dahin unbekannt, nicht 0)." : "")}
<div class="mut" style="font-size:13px">Maßgeblich ist nach dem Ende die Sicht „7 × 24 Stunden“ (sie enthält den angebrochenen ersten Tag vollständig). Erkannte Probleme, vorgeschlagene Maßnahmen und Zeitersparnis zählt der Agent nicht – dort steht „unbekannt“; die Zeitschätzung unter „Dir abgenommen“ ist keine Messung. Zu finden unter: ${esc(MESS_ORT)}.</div></div>`;
}
/* ab 2.58: Abgrenzung der Zählungen – warum dieselbe Woche an verschiedenen Stellen verschiedene Zahlen zeigt.
   Reine Erklärung der Definitionen (keine Zahl wird umgerechnet oder angeglichen). */
const MESS_ABGRENZUNG = [
  ["Messung Echtbetrieb (fest)", "nur Zähler des Agenten, fester Zeitraum ab dem ersten Lauf von Agent 1.13.0, nie zurückgesetzt; Probleme, Maßnahmen und Zeitersparnis zählt der Agent nicht – dort steht „unbekannt“"],
  ["Selbstständigkeit / Dir abgenommen (7 Tage)", "gleitende 7 Tage bis jetzt; Agent-Aufträge UND Aktionen dieses Geräts; erkannte Probleme und vorbereitete Entscheidungen werden mitgezählt"],
  ["Routinen und Tests", "Messung: nur Agent-Zähler im festen Zeitraum; gleitende Sicht: Agent-Aufträge und App-Prüfungen der letzten 7 Tage – darum größer"],
  ["Zeitersparnis", "„geschätzt“ ist eine Rechnung aus festen Minutenwerten je erledigter Art, keine Messung; gemessen wird sie nicht – daher „unbekannt“"],
  ["Eingang ↔ Warteschlange", "Eingang = offene Vorgänge für dich (bis 14 Tage); Warteschlange = Aufträge, die der Agent noch bearbeitet"],
  ["Entscheidungen", "„Entscheidung nötig“ in der App zählt App-Entscheidungen; Entscheidungsvorlagen des Agenten stehen im Eingang"],
];
const MESS_ABGRENZUNG_HTML = `<details class="agd" id="agMessAbgrenzung"><summary class="mut">Warum die Zahlen an verschiedenen Stellen abweichen</summary><ul class="mut" style="font-size:13px;margin:0 0 0 18px;padding:0">${MESS_ABGRENZUNG.map(([a, b]) => `<li><b>${a}</b>: ${b}</li>`).join("")}</ul></details>`;
/* ab 2.58 (Agent 1.21.0): fortlaufende Wochen NACH dem festen Messzeitraum – dieselben Zählregeln, je Woche getrennt;
   der feste Zeitraum oben bleibt unverändert. Ältere Agenten liefern nichts → nichts angezeigt. */
function messungFortlaufendHtml(W) {
  if (!Array.isArray(W) || !W.length) return "";
  const wert = (v) => (v === null || v === undefined ? "unbekannt" : String(v));
  const zeile = (w) => {
    const e = w.echt || {};
    const teile = ["selbst abgeschlossen " + wert(e.selbstErledigt), "KI ok/fehl " + wert(e.kiAnalysenOk) + "/" + wert(e.kiAnalysenFehl), "Claude " + wert(e.claudeRueckgriffe), "Eingriffe " + wert(e.eingriffe), "Wirkung belegt " + wert(e.wirkungBelegt), "Routine " + wert(w.routineGesamt), "Tests " + wert(w.simuliertGesamt)];
    return `<li data-woche="${esc(String(w.woche))}"><b>Woche ${esc(String(w.woche))}</b> (${esc(w.von || "")} bis ${esc(w.bis || "")}, ${w.fertig ? "abgeschlossen" : "läuft – kein Endwert"}${w.tageOhneDaten ? ", " + esc(String(w.tageOhneDaten)) + " Tag(e) ohne Daten = unbekannt" : ""}): ${esc(teile.join(" · "))}</li>`;
  };
  return `<div id="agMessFortlaufend"><div class="mut" style="font-size:13px"><b>Fortlaufend nach dem Messzeitraum</b> · je 7 Kalendertage (UTC), gleiche Zählregeln wie oben, vergleichbar mit der Sicht „7 Kalendertage“. Geschätzte Zeitersparnis ist keine Messung und fehlt hier bewusst.</div><ul class="mut" style="font-size:13px;margin:0 0 0 18px;padding:0">${W.map(zeile).join("")}</ul></div>`;
}
/* ab 2.54: Auswertung des festen Messzeitraums (Agent ab 2.54-Code; ältere Agenten liefern sie nicht → nichts angezeigt).
   Nach Ablauf zeigt die Zeile oben ein gleitendes 7-Tage-Fenster; maßgeblich für die Bewertung ist dieser feste Zeitraum. */
const MESS_ART = { fakt: "Fakt", schluss: "Schluss", hinweis: "Hinweis", keine_aussage: "keine Aussage" };
function messungAuswertungHtml(a) {
  if (!a) return "";
  if (!a.fertig) return a.endetAm ? `<div class="mut" style="font-size:13px" id="agMessAusw">Auswertung des Messzeitraums ${esc(a.von || "")} bis ${esc(a.bis || "")} erst nach dem Ende (${esc(new Date(a.endetAm).toLocaleString("de-DE"))}).</div>` : "";
  return `<div id="agMessAusw"><div class="mut" style="font-size:13px"><b>Auswertung Messzeitraum ${esc(a.von)} bis ${esc(a.bis)}</b> · ${esc(String(a.tageMitDaten))} von 7 Tagen mit Daten</div><ul class="mut" style="font-size:13px">${(a.bewertung || []).map((b) => `<li data-art="${esc(b.art)}">${esc(MESS_ART[b.art] || b.art)}: ${esc(b.t)}</li>`).join("")}</ul><div class="mut" style="font-size:13px">${esc(a.hinweis || "")}</div></div>`;
}
/* ab 2.43: „erfolgreich“ aufgeteilt – Routine (Lagebild, Prüfungen), eigene Erledigung, Claude, App; Tests getrennt.
   Ursache der Verwirrung „16 erfolgreich“ vs. „0 ausgeführte Aktionen“: fast alle Erfolge waren Routine ohne Geschäftswirkung. */
function aufErfolgAufteilung(m) {
  const g = (k) => m[k] || 0;
  const teile = [["Routine", g("routineErledigt")], ["selbst erledigt", g("selbstErledigt")], ["Claude", g("claudeErfolgreich")], ["App", g("appErfolgreich")]].filter((x) => x[1]);
  const test = g("test_erfolgreich");
  const t = (teile.length ? "davon " + teile.map((x) => x[0] + " " + x[1]).join(" · ") : "") + (test ? (teile.length ? "; " : "") + "Testaufträge getrennt: " + test : "") + (g("uebersprungen") ? "; übersprungen (kein Erfolg): " + g("uebersprungen") : "") + "; belegte Geschäftswirkung: " + g("wirkungBelegt");
  return `<div class="mut" id="agErfolgTeile" style="font-size:13px">${esc(t.replace(/^; /, ""))}</div>`;
}
function eingangAnalyseHtml(e) {
  if (!e) return "";
  return `<details class="card agd" id="agEingangAnalyse"><summary><b>Eingang geordnet</b> <span class="mut">· ${esc(e.kurz || "")}</span></summary>
<ul class="mut" style="font-size:13px;margin:0 0 0 18px;padding:0">${Object.entries(e.warum || {}).map(([k, t]) => `<li><b>${esc(String((e.klassen || {})[k] || 0))} × ${esc(k)}</b>: ${esc(t)}${(e.aeltesteTage || {})[k] ? " (ältester " + esc(String(e.aeltesteTage[k])) + " Tage)" : ""}</li>`).join("")}</ul>${e.ersetzt ? `<div class="mut" id="agEingangErsetzt" style="font-size:13px">${esc(String(e.ersetzt))} ältere technische Stände wurden durch den neuesten ersetzt (unter „Erledigt“ weiter nachlesbar).</div>` : ""}${e.unterschied ? `<div class="mut" id="agEingangUnterschied" style="font-size:13px">${esc(e.unterschied)}</div>` : ""}</details>`;
}
/* ab 2.42.0: Benachrichtigungen – Knopf nur, wenn beim Agenten freigegeben (PUSH_AKTIV) und das Gerät Push kann */
const pushMoeglich = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";
function pushHtml() {
  const st = typeof AGENT !== "undefined" && AGENT.status;
  if (!st || !st.push || !st.push.bereit) return "";
  if (!pushMoeglich()) return `<p class="mut" style="font-size:13px" id="agPush">Benachrichtigungen: auf diesem Gerät nicht möglich (iPhone/iPad: App über den Home-Bildschirm öffnen).</p>`;
  const an = typeof Notification !== "undefined" && Notification.permission === "granted" && AUF.pushAn;
  return `<div id="agPush" class="row"><button data-a="${an ? "agPushAus" : "agPushAn"}">${an ? "Benachrichtigungen ausschalten" : "Benachrichtigungen erlauben"}</button></div><p class="mut" style="font-size:13px">Nur bei wichtigen Ereignissen, höchstens 3 am Tag, ohne Inhalte („Neue wichtige Meldung“).</p>`;
}
async function pushEinschalten() {
  const st = await agentCall("push/status");
  if (!st.bereit || !st.publicKey) throw new Error("Benachrichtigungen sind beim Agenten nicht freigegeben");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Benachrichtigungen wurden auf diesem Gerät nicht erlaubt");
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(st.publicKey.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((st.publicKey.length + 3) % 4)), (c) => c.charCodeAt(0));
  const abo = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await agentCall("push/abo", { abo: { endpoint: abo.endpoint } }); // nur die Adresse, keine Schlüssel (es werden nie Inhalte gesendet)
  AUF.pushAn = true;
  await kvPut("push-an", true).catch(() => {});
  return true;
}
async function pushAusschalten() {
  const reg = await navigator.serviceWorker.ready;
  const abo = await reg.pushManager.getSubscription();
  await agentCall("push/abmelden", abo ? { endpoint: abo.endpoint } : {});
  if (abo) await abo.unsubscribe().catch(() => false);
  AUF.pushAn = false;
  await kvPut("push-an", false).catch(() => {});
  return true;
}
/* Zeitangaben eindeutig: Ortszeit des Geräts und UTC (der Agent rechnet in UTC) */
function zeitLokalUtc(t) {
  if (!t) return "–";
  const d = new Date(t);
  return d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " Ortszeit (" + d.toISOString().slice(11, 16) + " UTC)";
}
function dauerDe(ms) {
  const h = Math.round(ms / 36e5);
  return h < 48 ? h + " Std." : Math.round(h / 24) + " Tagen";
}
/* ab 2.46: zwei Datenquellen, verständlich getrennt (Praxisbefund 15.12.: Agent „6 unwirksam“, Zusammenfassung „0 unwirksam“).
   Agent: bewertet seine EIGENEN Hinweise und Vorschläge (z. B. Webseiten-Sicherheit) anhand der Zusammenfassung.
   App/Zusammenfassung: zählt DEINE Maßnahmen, die du selbst ausgewertet hast. Beide nutzen dieselben sechs Lernzustände. */
const LERN_ZUSTAENDE = ["nicht umgesetzt", "in Bearbeitung", "umgesetzt, noch nicht bewertbar", "keine Datengrundlage", "nachweislich wirksam", "nachweislich unwirksam"];
function lernstandHinweis(ln) {
  const t = [];
  if (!ln.regel) t.push("⚠️ Bewertet nach der alten Regel (bis Agent 1.9.0): „unwirksam“ ohne belegte Umsetzung ist dort möglich. Agent 1.11.0 bewertet beim nächsten Lauf (alle 15 Min.) automatisch neu – nicht erst bei der Wochenauswertung.");
  if (ln.neuBewertet) t.push("Neu bewertet " + zeitLokalUtc(ln.neuBewertet.at) + ": " + ln.neuBewertet.grund + (ln.neuBewertet.vorher ? " – vorher " + ln.neuBewertet.vorher.unwirksam + " „unwirksam“, jetzt " + ((ln.massnahmen && ln.massnahmen.unwirksam) || 0) : "") + ".");
  t.push("Hier: Hinweise und Vorschläge des Agenten. Die Zusammenfassung zählt dagegen deine selbst ausgewerteten Maßnahmen – deshalb können die Zahlen abweichen. Zustände: " + LERN_ZUSTAENDE.join(" · ") + ".");
  return `<div class="mut" style="font-size:13px" id="agLernHinweis">${t.map(esc).join("<br>")}</div>`;
}
function auftraegeHtml() {
  const d = AUF.daten;
  if (!d) return `<p class="mut" id="agAufLeer">${esc(AUF.fehler || "Wird geladen …")}</p>`;
  const m = d.metrik7 || {};
  const lb = d.lagebild;
  const ln = d.lernen;
  // ab 2.45: Das Lagebild ist eine tägliche Momentaufnahme (ab 06:00 UTC). Ursache „Keine offenen Aufträge“ neben „17 offen /
  // 2 Aufträge“: die Zahlen stammten aus der Momentaufnahme vom Morgen, die Liste darunter ist aktuell. Jetzt mit Zeitstempel in
  // Ortszeit und UTC, Alter, und den aktuellen Zahlen aus derselben Abfrage wie die Liste (eine Datenquelle).
  const lbAlt = lb && lb.at ? Date.now() - lb.at : 0;
  const lbHtml = lb ? `<div class="card" id="agLagebild"><b>Lagebild${lbAlt > 3 * 36e5 ? " – Momentaufnahme" : ""}</b><p style="margin:4px 0">${esc(lb.kurz || "")}</p><div class="mut" style="font-size:13px" id="agLagebildStand">Stand ${zeitLokalUtc(lb.at)}${lbAlt > 3 * 36e5 ? " · vor " + dauerDe(lbAlt) + " erstellt – historisch, nicht der aktuelle Stand" : ""}</div><div class="mut" style="font-size:13px" id="agLagebildJetzt">Jetzt (${zeitLokalUtc(AUF.at || Date.now())}): ${pl(d.offen.length, "offener Auftrag", "offene Aufträge")}${typeof AGENT !== "undefined" && AGENT && Array.isArray(AGENT.items) ? " · " + AGENT.items.filter((i) => i.status === "offen").length + " offen im Eingang" : ""}</div></div>` : "";
  return `<div id="agAuf">${lbHtml}
<h3>Offen (${d.offen.length})</h3>${d.offen.length ? d.offen.map((a) => auftragHtml(a, true)).join("") : `<p class="mut">Keine offenen Aufträge – der Agent legt sie bei Veränderungen selbst an.</p>`}
${d.zuletzt.length ? `<h3>Zuletzt (14 Tage)</h3>${d.zuletzt.slice(0, 10).map((a) => auftragHtml(a, false)).join("")}` : ""}
<div class="mut" style="font-size:13px">Letzte 7 Tage</div><div class="kv"><span class="lbl">angelegt</span><b class="zahl">${m.erkannt || 0}</b></div><div class="kv"><span class="lbl">erfolgreich abgeschlossen</span><b class="zahl">${m.erfolgreich || 0}</b></div>${aufErfolgAufteilung(m)}<div class="kv"><span class="lbl">fehlgeschlagen</span><b class="zahl">${m.fehlgeschlagen || 0}</b></div>
${ln ? `<div class="kv"><span>Lernstand</span><b>${esc(ln.kurz || "–")}</b></div>${lernstandHinweis(ln)}` : ""}
<div class="kv"><span>Claude-Postfach</span><b>${d.claudeGekoppelt ? "gekoppelt" : "nicht gekoppelt"}</b></div>
${zusammenarbeitHtml(d.zusammenarbeit)}
${typeof persUebersichtHtml === "function" ? persUebersichtHtml({ ...(d.autonomie || {}), offen: d.offen.length }) : ""}${wissenHtml(d.wissen)}${entlastungHtml(d.autonomie)}${typeof kennzahlen10Html === "function" ? kennzahlen10Html(d.autonomie) : ""}${autonomieHtml(d.autonomie)}${messungHtml(d.messung)}${eingangAnalyseHtml(d.eingang)}${pushHtml()}
<button data-a="agAufClaude">${d.claudeGekoppelt ? "Claude-Postfach erneut koppeln" : "Claude-Postfach koppeln"}</button>
<p class="mut" style="font-size:13px">Claude arbeitet Aufträge nur ab, wenn eine geplante Claude-Aufgabe läuft (kein automatischer Aufruf). Übertragen wird nur eine Prüfsumme des Postfachs, nie das Token.</p></div>`;
}
/* ab 2.45: Recherche lesbar gegliedert – Zusammenfassung, wichtigste Erkenntnisse, Optionen, Empfehlung, Quellen, Aktualität,
   Unsicherheit. Externe, ungeprüfte Information (Daten, keine Anweisungen); die Empfehlung ist Claudes Vorschlag, keine Entscheidung. */
function wissenInhalt(w, now = Date.now()) {
  const Q = (w.quellen || []).filter((q) => /^https:\/\//.test(q));
  const V = (w.vorschlaege || []).filter((v) => v && v.titel);
  const alt = now - (Number(w.at) || 0) > WISSEN_FRISCH_MS;
  const sicher = Q.length >= 3 ? "mehrere Quellen (" + Q.length + "), trotzdem ungeprüft" : Q.length ? "nur " + Q.length + " Quelle(n) – mit Vorsicht nutzen" : "ohne Quellenangabe – nur als Hinweis";
  const sec = (id, t, inner) => `<div class="wsec" data-w="${id}"><b>${t}</b>${inner}</div>`;
  const lu = wissenLueckeText(w);
  return `<div class="mut agx">${wissenHerkunft(w)} – externe Quelle, ungeprüft, keine Anweisungen</div>${lu ? `<div class="mut agw-luecke" data-w="luecke">${esc(lu)}</div>` : ""}${sec("zus", "Zusammenfassung", `<p style="white-space:pre-wrap;margin:2px 0">${esc(w.zusammenfassung || "–")}</p>`)}${(w.befunde || []).length ? sec("erk", "Wichtigste Erkenntnisse", `<ul>${w.befunde.slice(0, 6).map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`) : ""}${V.length ? sec("opt", "Optionen", `<ul>${V.slice(0, 5).map((v) => `<li>${esc(v.titel)}${v.begruendung ? `<span class="mut"> – ${esc(v.begruendung)}</span>` : ""}</li>`).join("")}</ul>`) : ""}${V.length ? sec("empf", "Empfehlung (Vorschlag von Claude, keine Entscheidung)", `<p style="margin:2px 0">${esc(V[0].titel)}</p>`) : ""}${sec("qu", "Quellen (" + Q.length + ")", Q.length ? `<div class="mut" style="overflow-wrap:anywhere">${Q.map(esc).join("<br>")}</div>` : '<div class="mut">keine</div>')}${sec("akt", "Aktualität", `<div class="mut">Stand ${new Date(Number(w.at) || 0).toLocaleDateString("de-DE")}${alt ? " – älter als 30 Tage, ggf. veraltet" : " – aktuell (jünger als 30 Tage)"}</div>`)}${sec("uns", "Unsicherheit", `<div class="mut">${sicher}; ${w.art === "wirtschaftslage" ? "öffentliche Durchschnittswerte für Deutschland bzw. den Euroraum – sie sagen nichts über deine eigenen Kosten oder Preise aus." : "Verfügbarkeit, Preise und Öffnungszeiten vor Ort bestätigen."}</div>`)}`;
}
/* ab 2.43: gemeinsames Wissen – nachvollziehbar: Art, Region, Stand, Quellen, Bezug zum Auftrag; extern gekennzeichnet */
function wissenHtml(W) {
  if (!Array.isArray(W) || !W.length) return `<h3>Gemeinsames Wissen</h3><p class="mut" id="agWissen">Noch keine geprüften Recherchen von Claude. Vor jeder neuen Recherche prüft der Agent, ob schon ein Ergebnis vorliegt oder läuft.</p>`;
  return `<h3>Gemeinsames Wissen (${W.length})</h3><div id="agWissen">${W.slice(0, 8)
    .map((w) => `<details class="card agw-w"><summary><b>${esc(WISSEN_NAME[w.art] || w.art)}${w.region ? " · " + esc(w.region) : ""}</b><span class="mut"> · ${agTime(w.at)}${w.frisch ? "" : " · älter als 30 Tage"}${(w.unvollstaendig || []).length ? " · unvollständig" : ""} · ${(w.quellen || []).length} Quelle(n)</span></summary>${wissenInhalt(w)}<div class="mut" style="font-size:13px">Auftrag ${esc(String(w.auftrag || "").slice(0, 8))}</div></details>`)
    .join("")}</div>`;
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
    ? `<div class="card rec warn" id="agZfFrage"><b>Zusammenfassung an den Hintergrund-Agenten freigeben?</b><p>Übertragen werden nur die Kategorien und Zahlen aus der Vorschau oben – nie Aufgabentitel, Gedächtnis, Chats, Namen, Kundendaten, Beträge oder Zugangsdaten. Der Agent nutzt sie, um Probleme früher zu erkennen. Widerruf jederzeit, er löscht sofort.</p><div class="row"><button class="p" data-a="agZfJa"${AUF.zfBusy ? " disabled" : ""}>Ja, freigeben</button><button data-a="agZfNein">Abbrechen</button></div></div>`
    : "";
  const knopf = AUF.zfBusy ? `<button disabled aria-disabled="true">Wird übertragen …</button>` : !z || !z.aktiv ? `<button data-a="agZfFrei" disabled aria-disabled="true">Freigeben (nicht verfügbar)</button>` : z.an ? `<button data-a="agZfJetzt">Jetzt übertragen</button>` : `<button class="p" data-a="agZfFrei">Freigeben …</button>`;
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
    } else if (a === "agPushAn") {
      await act("agent.push_an", "gruender", () => pushEinschalten());
      msg = "Benachrichtigungen auf diesem Gerät eingeschaltet";
    } else if (a === "agPushAus") {
      await act("agent.push_aus", "gruender", () => pushAusschalten());
      msg = "Benachrichtigungen ausgeschaltet";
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
      if (AUF.zfBusy) return true; // ab 2.42.0: zweites Tippen während der Übertragung wird ignoriert
      AUF.zfBusy = true;
      AUF.zfFrage = false;
      agentLocal();
      try {
        if (a === "agZfJa") {
          const r = await act("agent.zf_freigeben", "gruender", () => agentCall("zusammenfassung", { aktion: "freigeben" }));
          if (r && r.refused) throw new Error(r.error);
          AUF.zf = await agentCall("zusammenfassung", { aktion: "status" });
        }
        const s2 = await zfSenden(S, Date.now(), { erzwingen: true });
        if (!s2.ok) throw new Error(s2.grund || "nicht übertragen");
        AUF.zfFehler = null;
        msg = (a === "agZfJa" ? "Freigegeben und übertragen" : s2.unveraendert ? "Unverändert – bereits übertragen" : "Übertragen") + " (Prüfsumme " + (s2.hash || "–") + ")";
      } catch (e) {
        AUF.zfFehler = zfFehlerText(e);
        msg = a === "agZfJa" && AUF.zf && AUF.zf.an ? "Freigegeben, aber Übertragung fehlgeschlagen – siehe Hinweis" : "Nicht möglich – siehe Hinweis";
      } finally {
        AUF.zfBusy = false;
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
