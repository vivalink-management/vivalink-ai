/* Hintergrund-Agent „vivalink-agent“ (ab 2.19, Baustein A): Anzeige und Bedienung in der App.
   Der Agent läuft als Cloudflare Worker mit Zeitplan und arbeitet auch bei ausgeschalteten Geräten (server/agent-core.mjs).
   Die App zeigt seinen Zustand, den Eingang (Freigabe-Warteschlange), Autonomiestufen, Not-Aus, Protokoll und Kontingente.
   Zugang: derselbe Tresor-Zugang wie die Synchronisierung (nur gekoppelte Geräte); ohne Adresse (VL_AGENT_URL) inaktiv.
   Inhalte externer Quellen werden nur als Text angezeigt (esc), nie als Anweisung ausgeführt. */
const agentUrl = () => window.VL_AGENT_URL || "";
let AGENT = { status: null, items: [], recent: [], at: 0, error: null, confirm: null };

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
    const [st, e] = await Promise.all([agentCall("status"), agentCall("eingang")]); // ab 2.36 parallel statt nacheinander
    AGENT = { ...AGENT, status: st, items: e.items || [], recent: e.recent || [], at: Date.now(), error: null };
    await kvPut("agent-cache", { status: st, items: AGENT.items, at: AGENT.at }).catch(() => {});
    if (typeof belegeAuto === "function") await belegeAuto().catch(() => 0); // ab 2.33: Rechnungen/Mahnungen → Finanz-Entwurf
    if (typeof agentDatenLaden === "function") await agentDatenLaden().catch(() => null); // ab 2.34: Stripe und Besucherzahlen (höchstens alle 30 Min.)
    if (typeof auftraegeAppAusfuehren === "function" && st.auftraege) await auftraegeAppAusfuehren().catch(() => 0); // ab 2.41: App-Aufträge (höchstens alle 30 Min.)
    if (typeof zfAutoErneuern === "function" && st.auftraege) await zfAutoErneuern().catch(() => 0); // ab 2.41.1: freigegebene Zusammenfassung höchstens alle 12 Std. erneuern
    if (typeof vorberichtLaden === "function" && st.auftraege) await vorberichtLaden().catch(() => null); // ab 2.53: Wochen-Vorbericht des Agenten (höchstens alle 30 Min.)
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
/* Kategorie eines Vorgangs für die Darstellung (ab 2.36; nur Anzeige, keine Logik) */
/* ab 2.43: Herkunft vor Inhalt. Früher reichte das Wortstück „beleg“ irgendwo im Text (auch „öffentlich belegt“ in einer
   Claude-Recherche) für „Rechnung/Beleg“. Jetzt: Ergebnisse von Claude und Entscheidungsvorlagen des Agenten werden nach
   ihrer Herkunft eingeordnet; „Rechnung/Beleg“ nur für E-Mails (bzw. Vorgänge mit E-Mail-Herkunft) und nur bei ganzen
   Wörtern. */
const AG_BELEG_WORT = /\b(rechnung|rechnungen|beleg|belege|mahnung|quittung|zahlungserinnerung|invoice)\b/i;
function agHerkunftArt(it) {
  const idem = String(it.idem || "");
  if (it.quelle === "claude" || idem.startsWith("auftrag:c:")) return "claude";
  if (idem.startsWith("auftrag:e:")) return "entscheidung";
  if (it.quelle === "email" || /^E-Mail von /.test(String(it.detail || ""))) return "email";
  if (it.extern) return "extern";
  return "agent";
}
function agKat(it) {
  const t = String(it.titel || "") + " " + String(it.detail || "").slice(0, 300);
  if (it.status === "erledigt" || it.status === "freigegeben") return ["erledigt", "Erledigt"];
  const h = agHerkunftArt(it);
  if (h === "claude") return ["recherche", "Recherche-Ergebnis"];
  if (h === "entscheidung") return ["entscheidung", "Entscheidung"];
  // ab 2.45: technische Meldungen (GitHub, CI, Tests, Sicherheit) sind nie Belege – auch alte, vom Agenten falsch
  // eingeordnete Vorgänge; Zahlungsbestätigungen werden als solche gezeigt
  if (h === "email" && typeof belegArt === "function") {
    const von = (String(it.detail || "").match(/^E-Mail von ([a-z0-9.-]+\.[a-z]{2,})/i) || [])[1] || "";
    const betreff = String(it.titel || "").replace(/^[^:]*:\s*/, "");
    const a = belegArt(betreff, von, /^Zahlungserinnerung/.test(it.titel || "") ? "mahnung" : "");
    if (a === "technik" || a === "technik_fehler") return ["technik", "Technische Meldung"];
    if (a === "sicherheit") return ["technik", "Sicherheitsmeldung"];
    if (a === "zahlung") return ["beleg", "Zahlungsbestätigung"];
  }
  if (h === "email" && AG_BELEG_WORT.test(t)) return ["beleg", "Rechnung/Beleg"];
  if (!it.extern && it.sev >= 3) return ["kritisch", "Störung"];
  if (it.extern) return ["extern", agKategorie(it) ? "Kundenservice" : it.quelle === "email" ? "E-Mail" : "Extern"];
  if (/vorschlag|verbesser|optimier|empfehl/i.test(t)) return ["vorschlag", "Vorschlag"];
  return ["hinweis", "Hinweis"];
}
/* Kurzfassung: erste Zeile bzw. erster Satz, an einer Wortgrenze gekürzt */
function agKurz(d, max = 160) {
  const x = String(d || "").split(/\n/).map((l) => l.trim()).find((l) => l && !/^[`{<]/.test(l)) || "";
  if (x.length <= max) return x;
  const c = x.slice(0, max + 1),
    i = c.lastIndexOf(" ");
  return (i > max * 0.6 ? c.slice(0, i) : x.slice(0, max)) + " …";
}
/* ab 2.37: Jeder Vorgang beantwortet sechs Fragen – was passiert ist (Titel/Kurzfassung), warum es wichtig ist, wie
   dringend, was die KI schon getan hat, was vorbereitet ist (oder welche Information fehlt) und was du noch tun musst.
   Nur aus Titel, Text und Zustand abgeleitet (feste Regeln); externe Inhalte bleiben Daten. */
const agHerkunft = (it) => ((String(it.detail || "").match(/^E-Mail von ([^.(]+)/) || [])[1] || "").trim().toLowerCase();
function agWebAnbieter(it) {
  const z = ((AGENT.status && AGENT.status.ueberwachung && AGENT.status.ueberwachung.ziele) || []).find((x) => x && x.name && String(it.titel || "").includes(x.name));
  return (z && z.anbieter) || "";
}
function agErklaerung(it, kk, def) {
  const tx = String(it.titel || ""),
    d = String(it.detail || ""),
    e = { warum: "", getan: "", vorbereitet: "", fehlt: "" };
  if (/^Sicherheit der Webseite verbessern/.test(tx)) {
    const anb = agWebAnbieter(it);
    e.warum = "Ohne Sicherheits-Kopfzeilen ist die Webseite leichter für Einbettung in fremde Seiten oder untergeschobene Inhalte nutzbar. Die Webseite funktioniert normal.";
    e.getan = "Kopfzeilen der Startseite geprüft – nichts verändert.";
    // ab 2.38: Lösung je Anbieter – „_headers“ wirkt nur bei Cloudflare Pages bzw. Workern mit statischen Dateien
    if (/squarespace/i.test(anb)) {
      e.vorbereitet = "Bei Squarespace: Einstellungen › Website › SSL „Sicher“ und „HSTS Secure“ einschalten (Umleitung und HSTS).";
      e.fehlt = "Weitere Sicherheits-Kopfzeilen erlaubt Squarespace nicht – eine „_headers“-Datei wirkt dort nicht. Restrisiko akzeptieren oder einen vorgeschalteten Dienst prüfen (DNS-Änderung, deine Entscheidung).";
    } else if (/github/i.test(anb)) {
      e.vorbereitet = "Bei GitHub Pages: „Enforce HTTPS“ einschalten; eigene Kopfzeilen sind dort nicht möglich.";
    } else if (/Vorbereitete Lösung/.test(d) && (!anb || /cloudflare/i.test(anb))) e.vorbereitet = "Datei „_headers“ (unter „Technische Details“) – gilt nur für Cloudflare Pages bzw. Worker mit statischen Dateien; sonst Kopfzeilen-Regeln bei Cloudflare.";
    else e.fehlt = (anb ? "Die Webseite läuft laut Kopfzeile über " + anb + ". " : "") + "Ob dieser Anbieter eigene Sicherheits-Kopfzeilen erlaubt, ist offen – die vorbereitete Datei gilt nur für eine statische Webseite bei Cloudflare.";
  } else if (/^Defekte Links/.test(tx)) {
    e.warum = "Besucher landen auf einer Fehlerseite.";
    e.getan = "Alle Links der Startseite geprüft – nichts verändert.";
    e.vorbereitet = "Liste der betroffenen Adressen mit Fehlercode (siehe Text).";
  } else if (/^Verbesserungsvorschläge Webseite/.test(tx)) {
    e.warum = "Bessere Auffindbarkeit und Darstellung – kein Fehler.";
    e.getan = "Inhalt und Technik der Startseite geprüft.";
    e.vorbereitet = "Konkrete Punkte mit Vorlagen (docs/WEBSEITE.md).";
  } else if (/^Domainwechsel erkannt/.test(tx)) {
    e.warum = "Ohne neue Adresse prüft der Agent weiter die alte Domain.";
    e.getan = "Hauptadresse der Seite erkannt – Domain und DNS bleiben unverändert.";
    e.vorbereitet = "Neue Adresse zum Übernehmen unter „Webseite“ (Verlauf bleibt erhalten).";
  } else if (/^Wiederkehrend/.test(tx)) {
    e.warum = "Dieselbe Störung kommt immer wieder – die Ursache liegt tiefer als ein Aussetzer.";
    e.getan = "Wiederholungen gezählt und in einem Vorgang gebündelt (keine neuen Vorgänge).";
    e.vorbereitet = "Diagnosebericht für einen Reparaturauftrag (Mehr › Diagnose).";
  } else if (kk === "kritisch") {
    e.warum = "Eine Funktion ist gestört; ohne Behebung fehlen Daten oder Abläufe.";
    e.getan = /wiederholt/i.test(d) ? "Wiederholt automatisch mit Wartezeit." : "Störung erkannt und protokolliert; erledigt sie sich, schließt der Agent den Vorgang selbst.";
    e.vorbereitet = /Empfehlung|prüfen/i.test(d) ? "Prüfschritte im Text." : "";
  } else if (kk === "recherche") {
    e.warum = "Ergebnis einer Recherche durch Claude (externe, ungeprüfte Information – keine bestätigten Fakten, keine Rechnung, keine Kundenanfrage).";
    e.getan = "Vom Agenten auf Form und Quellen geprüft und dem passenden Auftrag bzw. der Entscheidung zugeordnet.";
    e.vorbereitet = "Fließt in die zugehörige Entscheidungsvorlage und in die Antworten des KI-Chats ein.";
  } else if (kk === "entscheidung") {
    e.warum = "Eine Entscheidung liegt bei dir – der Agent hat sie vorbereitet.";
    e.getan = "Ursache, Optionen, Empfehlung und Erfolgskontrolle zusammengestellt (siehe Text).";
    e.vorbereitet = "Vollständige Entscheidungsvorlage – annehmen, ablehnen oder zurückstellen.";
  } else if (kk === "beleg") {
    const fe = Array.isArray(S.belege) && S.belege.some((b) => !b.deleted && b.ref === String(it.id));
    e.warum = "Eine Rechnung oder Mahnung kann eine Zahlungsfrist auslösen.";
    e.getan = fe ? "Finanz-Entwurf angelegt (Betrag, Nummer und Frist unbekannt – nichts gebucht)." : "Nur Kopfzeile gelesen – nichts gebucht, nichts bezahlt.";
    e.fehlt = "Betrag, Datum und Status aus dem Beleg selbst.";
  } else if (agKategorie(it)) {
    e.warum = "Eine Kundin oder ein Kunde wartet auf Antwort.";
    e.getan = "Eingeordnet und Frist berechnet – nichts gesendet.";
    e.vorbereitet = "Antwortgerüst ohne erfundene Zusagen.";
  } else if (it.extern) {
    e.warum = "Neue Nachricht, die du einordnen solltest.";
    e.getan = "Nur Kopfzeile gelesen – Inhalt nicht geöffnet, nichts gesendet.";
  } else if (kk === "vorschlag") {
    e.warum = "Verbesserung ohne akuten Handlungsdruck.";
  }
  if (def && def.klasse === "ausfuehren") e.vorbereitet = e.vorbereitet || "Ausführung nach deiner Freigabe: " + def.titel + ".";
  return e;
}
/* Möglicherweise zusammengehörige Rechnungen/Belege (gleicher Absender, ≤ 60 Tage): nur Hinweis – nie zusammengeführt,
   gelöscht oder als dieselbe Zahlung gebucht */
function agBelegNachbarn(it, items) {
  const h = agHerkunft(it);
  if (!h) return [];
  return items.filter((o) => o !== it && o.status === "offen" && agKat(o)[0] === "beleg" && agHerkunft(o) === h && Math.abs((o.created || 0) - (it.created || 0)) <= 60 * 864e5);
}
function agentItemHtml(it, gruppe = [it]) {
  const st = AGENT.status || {};
  const def = (it.action && st.aktionen && st.aktionen[it.action.type]) || null;
  const area = (st.bereiche && st.bereiche[it.area] && st.bereiche[it.area].name) || it.area;
  const kl = def ? def.klasse : "vorbereiten";
  const ids = gruppe.length > 1 ? ` data-ids="${esc(gruppe.map((x) => x.id).join(","))}"` : "";
  const btns =
    it.status === "freigegeben"
      ? `<p class="mut">✅ Freigegeben – wird beim nächsten Lauf ausgeführt.</p>`
      : kl === "ausfuehren" || kl === "lesen"
        ? `<div class="row"><button class="s p" data-a="agDo" data-id="${esc(it.id)}" data-v="freigeben">${kl === "ausfuehren" ? "Freigeben" : "Ausführen"}</button><button class="s" data-a="agDo" data-id="${esc(it.id)}" data-v="ablehnen">Ablehnen</button><button class="s" data-a="agDo" data-id="${esc(it.id)}" data-v="spaeter">Später</button></div>`
        : agHerkunftArt(it) === "entscheidung"
          ? `<div class="row"><button class="s p" data-a="agDo" data-id="${esc(it.id)}" data-v="freigeben">Empfehlung annehmen</button><button class="s" data-a="agDo" data-id="${esc(it.id)}" data-v="ablehnen">Ablehnen</button><button class="s" data-a="agDo" data-id="${esc(it.id)}" data-v="spaeter">Zurückstellen</button></div>`
          : `<div class="row"><button class="s p" data-a="agDo" data-id="${esc(it.id)}"${ids} data-v="freigeben">${agHerkunftArt(it) === "claude" ? "Zur Kenntnis genommen" : "Erledigt"}</button><button class="s" data-a="agDo" data-id="${esc(it.id)}"${ids} data-v="spaeter">Später</button></div>`;
  const frist = agFrist(it);
  const ks = it.status !== "freigegeben" && agKategorie(it) ? `<button class="s" data-a="agKs" data-id="${esc(it.id)}">Antwort vorbereiten</button>` : "";
  const [kk, kn] = agKat(it);
  const kurz = agKurz(it.detail, 120); // ab 2.36.1 kürzer; der volle Text bleibt unter „Technische Details“
  // ab 2.36.1: jeder Vorgang nennt einen klaren nächsten Schritt
  const E = agErklaerung(it, kk, def);
  const naechst = def && def.klasse !== "vorbereiten"
    ? (kl === "ausfuehren" ? "Freigeben, wenn ausgeführt werden soll: " : kl === "lesen" ? "Ausführen lassen (nur lesend): " : "") + def.titel
    : /^Sicherheit der Webseite verbessern/.test(it.titel || "") && E.vorbereitet
      ? (/squarespace|github/i.test(agWebAnbieter(it)) ? "Einstellung beim Anbieter einschalten – oder „Später“" : "Datei „_headers“ beim Webseiten-Anbieter einfügen – oder „Später“")
      : E.fehlt && !/^Sicherheit/.test(it.titel || "") && kk !== "beleg"
        ? "Fehlende Angabe klären"
        : it.status === "freigegeben"
      ? ""
      : kk === "kritisch"
        ? "Details ansehen, Ursache beheben lassen und dann „Erledigt“ tippen"
        : kk === "entscheidung"
          ? "Vorlage lesen und entscheiden: Empfehlung annehmen, ablehnen oder zurückstellen (angenommen heißt nicht automatisch gelöst)"
        : kk === "recherche"
          ? "Ergebnis lesen – es fließt in die zugehörige Entscheidungsvorlage ein; nichts ist dadurch bestätigt"
        : kk === "beleg"
          ? "Unter Mehr › Finanzen › Belege prüfen und erfassen"
          : ks
            ? "„Antwort vorbereiten“ tippen und den Entwurf prüfen"
            : it.extern
              ? "Nachricht im Postfach lesen und entscheiden"
              : kk === "vorschlag"
                ? "Prüfen und übernehmen – oder „Später“"
                : "Zur Kenntnis nehmen und „Erledigt“ tippen";
  const mehr = it.detail && String(it.detail).trim() !== kurz;
  const nb = kk === "beleg" && it.status === "offen" ? agBelegNachbarn(it, AGENT.items || []) : [];
  const zl = (k, v, c = "") => (v ? `<div class="agw-z${c}"><b>${k}:</b> ${esc(v)}</div>` : "");
  const erkl =
    E.warum || E.getan || E.vorbereitet || E.fehlt || nb.length
      ? `<div class="agw">${zl("Warum wichtig", E.warum)}${it.sev < 2 && !frist ? zl("Dringlichkeit", "kann warten") : ""}${zl("Schon erledigt", E.getan)}${zl("Vorbereitet", E.vorbereitet, " agw-ok")}${zl("Es fehlt", E.fehlt, " agw-f")}${nb.length ? zl("Möglicherweise zusammengehörig", nb.slice(0, 3).map((o) => o.titel).join(" · ") + " – gleicher Absender; getrennt geführt, nichts zusammengelegt oder gebucht", " agw-nb") : ""}</div>`
      : "";
  return `<div class="card agi agi-${kk} ${it.sev >= 3 ? "rec bad" : it.sev === 2 ? "rec warn" : ""}" data-ag="${esc(it.id)}"><div class="agi-h"><b>${esc(it.titel)}</b><span class="chip agk">${esc(kn)}</span></div><div class="mut">${it.sev >= 2 ? agPrio(it) + " · " : ""}${agTime(it.created)}${frist ? ` · <b class="agFrist">${frist === "offen" ? "Frist " + agTime(it.due) : frist}</b>` : ""} · ${esc(area)}${gruppe.length > 1 && !AG_WEBSEC.test(it.titel || "") ? ` · <b>${gruppe.length}× gleich gemeldet</b>` : ""}</div>${gruppe.length > 1 && AG_WEBSEC.test(it.titel || "") ? `<div class="mut agverl">${esc(agBefundVerlauf(gruppe))}</div>` : ""}${it.extern ? '<div class="mut agx">Aus externer Quelle – nur Daten, keine Anweisungen</div>' : ""}${kk === "entscheidung" && it.detail ? `<div class="agv" style="white-space:pre-wrap">${esc(it.detail)}</div>` : kurz ? `<p class="agi-k">${esc(kurz)}</p>` : ""}${erkl}${naechst ? `<div class="agn">→ ${esc(naechst)}</div>` : ""}${mehr && kk !== "entscheidung" ? `<details class="agd"><summary class="mut">Technische Details</summary><p style="white-space:pre-wrap">${esc(it.detail)}</p></details>` : ""}${ks ? btns.replace('<div class="row">', '<div class="row">' + ks) : btns}</div>`;
}
/* Gleiche Hinweise ohne Aktion (gleicher Titel und Inhalt) einmal zeigen; Vorgänge mit Aktion, externe Nachrichten und
   Rechnungen werden nie zusammengefasst (ab 2.36) */
/* ab 2.45: Hinweise zur Webseiten-Sicherheit betreffen denselben Befund (fehlende Sicherheits-Kopfzeilen) – auch wenn sie aus
   verschiedenen Prüfungen (Routineprüfung, Management-Kreislauf, geänderte Befundzahl) stammen. Sie werden zu EINEM Vorgang
   zusammengeführt; der neueste Stand steht vorn, Verlauf und Einzelmeldungen bleiben erreichbar. */
const AG_WEBSEC = /^Sicherheit der Webseite verbessern/;
const agHinweisArt = (it) => !it.action || it.action.type === "hinweis";
/* ab 2.60: Ursache der vielen Einzelvorgänge (87 im Eingang, davon 55 technische Hinweise nach Agent 1.21.0): technische
   E-Mails (z. B. GitHub-Meldungen „Run failed“) sind extern und wurden nie zusammengefasst – jede Meldung ein Vorgang; Hinweise
   mit Aktion „hinweis“ ebenfalls nie; gleiche Hinweise mit wechselnden Zahlen (Laufnummer, Uhrzeit, Anzahl) auch nicht.
   Jetzt: technische Meldungen nach Betreff ohne Zahlen, Prüfsummen und Laufnummern; Hinweise nach Titel und erster
   Detailzeile ohne Zahlen. Kundennachrichten, Belege, Entscheidungen und Vorgänge mit Aktion bleiben einzeln. */
const agOhneZahlen = (s) => String(s || "").split("\n")[0].replace(/\b[0-9a-f]{7,40}\b/gi, "#").replace(/#?\d+([.,:]\d+)*/g, "#").replace(/\s+/g, " ").trim();
function agGruppenSchluessel(it, offen) {
  if (offen && AG_WEBSEC.test(it.titel || "")) return "websec";
  if (it.status !== "offen") return null;
  const kat = agKat(it)[0];
  if (kat === "technik" && (!it.action || it.action.type === "hinweis")) return "technik\u0000" + agOhneZahlen(it.titel);
  if (agHinweisArt(it) && !it.extern && (kat === "hinweis" || kat === "kritisch")) return "hinweis\u0000" + agOhneZahlen(it.titel) + "\u0000" + agOhneZahlen(it.detail);
  // wie bisher: übrige Hinweise ohne Aktion nur bei genau gleichem Titel und Inhalt
  return !it.action && !it.extern && kat !== "beleg" ? it.titel + "\u0000" + (it.detail || "") : null;
}
function agGruppen(items) {
  const out = [],
    by = new Map();
  for (const it of items) {
    const offen = it.status === "offen" || it.status === "spaeter";
    const k = agGruppenSchluessel(it, offen);
    if (k && by.has(k)) by.get(k).push(it);
    else {
      const g = [it];
      if (k) by.set(k, g);
      out.push(g);
    }
  }
  // neuester Stand zuerst (er trägt den aktuellen Befund)
  for (const g of out) if (g.length > 1 && AG_WEBSEC.test(g[0].titel || "")) g.sort((a, b) => (b.created || 0) - (a.created || 0));
  return out;
}
/* Verlauf eines zusammengeführten Befunds: erstmals erkannt, weiterhin vorhanden, verändert */
function agBefundVerlauf(g) {
  if (g.length < 2) return "";
  const t = g.map((x) => x.created || 0).filter(Boolean);
  const zahl = (x) => Number((String(x.titel || "").match(/\((\d+)\)\s*$/) || [])[1]) || null;
  const Z = g.map(zahl).filter((x) => x != null);
  const veraendert = new Set(g.map((x) => String(x.detail || "").split("\n")[0])).size > 1 || new Set(Z).size > 1;
  return "Erstmals erkannt " + agTime(Math.min(...t)) + " · weiterhin vorhanden (zuletzt " + agTime(Math.max(...t)) + ")" + (veraendert ? " · verändert" + (Z.length > 1 ? " (" + Z[Z.length - 1] + " → " + Z[0] + " Befunde)" : "") : " · unverändert") + " · " + g.length + " Meldungen zusammengeführt";
}
/* ab 2.45: Eingang nach Art gegliedert, jede Gruppe kompakt und aufklappbar – Einzelvorgänge bleiben vollständig erreichbar */
const AG_EINGANG = [
  ["entscheidung", "Entscheidungen", "warn", (k) => k === "entscheidung" || k === "vorschlag"],
  ["extern", "Externe Nachrichten", "blau", (k) => k === "extern"],
  ["beleg", "Rechnungen und Belege", "gold", (k) => k === "beleg"],
  ["technik", "Technische Hinweise", "tuerkis", (k) => k === "kritisch" || k === "technik" || k === "hinweis"],
  ["recherche", "Rechercheergebnisse", "violett", (k) => k === "recherche"],
  ["sonst", "Sonstige Vorgänge", "grau", () => true],
];
function agEingangHtml(G) {
  const fach = AG_EINGANG.map((x) => ({ x, L: [] }));
  for (const g of G) {
    // Sicherheitshinweise zur Webseite enthalten „verbessern“, sind aber technische Hinweise, keine Entscheidung
    const k = AG_WEBSEC.test(g[0].titel || "") ? "technik" : agKat(g[0])[0];
    fach.find((f) => f.x[3](k)).L.push(g);
  }
  const zahl = (L) => L.reduce((n, g) => n + g.length, 0);
  const kopf = fach.filter((f) => f.L.length).map((f) => f.x[1] + " " + f.L.length).join(" · ");
  return `<div class="card" id="agEinSum"><b>${G.length} ${G.length === 1 ? "Vorgang" : "Vorgänge"}</b><div class="mut">${esc(kopf)}</div></div>` +
    fach
      .filter((f) => f.L.length)
      .map((f) => {
        const dr = f.L.some((g) => g[0].sev >= 2);
        const body = f.L.map((g) => agentItemHtml(g[0], g)).join("");
        return `<details class="mgrp agein" id="mg-agE-${f.x[0]}"${MORE_OPEN.has("agE-" + f.x[0]) || dr || G.length <= 5 ? " open" : ""}><summary>${icBox(f.x[0] === "beleg" ? "finance" : f.x[0] === "technik" ? "pulse" : f.x[0] === "recherche" ? "info" : f.x[0] === "extern" ? "mail" : "tasks", f.x[2])}<span>${f.x[1]} (${f.L.length})<span class="mut">${zahl(f.L) > f.L.length ? zahl(f.L) + " Meldungen, zusammengefasst" : dr ? "Aufmerksamkeit nötig" : "aufklappen"}</span></span></summary>${body}</details>`;
      })
      .join("");
}
/* Abschnitt des Agenten: eingeklappt, Zustand bleibt beim Aktualisieren erhalten; „auf“ = öffnet sich, wenn er Aufmerksamkeit braucht */
const agGrp = (id, icon, ton, title, sub, body, auf = false) => `<details class="mgrp" id="mg-${id}"${MORE_OPEN.has(id) || auf ? " open" : ""}><summary>${icBox(icon, ton)}<span>${title}<span class="mut">${sub}</span></span></summary>${body}</details>`;
const agBar = (n, max) => {
  const p = max ? Math.min(100, Math.round(((n || 0) / max) * 100)) : 0;
  return `<div class="bar ${p >= 80 ? "warn" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><span style="width:${p}%"></span></div>`;
};
let AG_SEQ = 0;
async function agentSheet(msg = "") {
  if (!agentUrl()) {
    sheet(`<h1>Hintergrund-Agent</h1><div class="card rec warn">Vorbereitet, noch nicht freigegeben. Der Agent arbeitet nach der Freigabe rund um die Uhr im Hintergrund – auch wenn iPhone und iPad aus sind – und legt dir hier Vorgänge zur Entscheidung vor.</div><button data-a="close">Schließen</button>`);
    return;
  }
  const my = ++AG_SEQ;
  // ab 2.36: bekannten Stand sofort zeigen und im Hintergrund aktualisieren (vorher Wartezeit bis zu beiden Antworten)
  if (!AGENT.status) {
    const c = await kvGet("agent-cache").catch(() => null);
    if (c && !AGENT.status) Object.assign(AGENT, { status: c.status, items: c.items || [], at: c.at });
  }
  if (AGENT.status) agentPaint(msg, true);
  else sheet(`<h1>Hintergrund-Agent</h1><p class="mut" id="agLoad">Wird geladen …</p><button data-a="close">Schließen</button>`);
  await Promise.all([agentRefresh(), typeof auftraegeLaden === "function" ? auftraegeLaden() : null]); // ab 2.41: Aufträge parallel
  if (my !== AG_SEQ) return; // inzwischen erneut geöffnet oder Aktion ausgeführt
  const sh = $("#sheet");
  if (!sh || sh.hidden || !sh.querySelector("#agState, #agLoad")) return; // Fenster geschlossen oder anderes Fenster offen
  const ae = document.activeElement;
  if (ae && sh.contains(ae) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)) return; // Eingabe nicht überschreiben
  if (!AGENT.status) {
    sheet(`<h1>Hintergrund-Agent</h1><div class="card rec bad">${esc(AGENT.error || "Nicht erreichbar")}</div><div class="row"><button data-a="agent">Erneut versuchen</button><button data-a="close">Schließen</button></div>`);
    return;
  }
  const box = sh.firstElementChild,
    top = box ? box.scrollTop : 0;
  agentPaint(msg, false);
  if (sh.firstElementChild) sh.firstElementChild.scrollTop = top;
}
/* Übersicht: auf einen Blick, ob alles läuft */
function agentOverview(st, laedt) {
  const s = st.einstellungen;
  const aus = s.notaus || st.abgeschaltet;
  const g = st.gesundheit;
  const open = AGENT.items.filter((i) => i.status === "offen");
  const dr = open.filter((i) => i.sev >= 3).length;
  const u = st.ueberwachung;
  const ziele = (u && u.ziele) || [];
  const down = ziele.filter((x) => x.ok === false).length;
  const e = st.email;
  const mail = !e ? null : !e.bereit ? ["mut", "nicht eingerichtet"] : e.widerrufen ? ["bad", "Zugang widerrufen"] : !e.verbunden ? ["mut", "nicht verbunden"] : e.fehler ? ["warn", "verbunden, letzter Abruf gestört"] : ["ok", "verbunden · letzter Abruf " + (e.letzterAbruf ? agTime(e.letzterAbruf) : "noch keiner")];
  const alt = st.letzterLauf ? Math.round((Date.now() - st.letzterLauf) / 6e4) : null;
  const zeile = (k, v, cls = "") => `<div class="kv"><span class="mut">${k}</span><b class="${cls}">${v}</b></div>`;
  return `<div class="card ${aus ? "rec bad" : ""}" id="agState"><div class="row sp" style="flex-wrap:nowrap;margin:0"><b class="agstat ${aus ? "bad" : "ok"}">Status: ${st.abgeschaltet ? "auf dem Server abgeschaltet" : s.notaus ? "angehalten (Not-Aus)" : "aktiv"}</b><button class="s" data-a="agRun">Jetzt prüfen</button></div>
${zeile("Letzter Lauf", agTime(st.letzterLauf) + (alt != null ? " (vor " + (alt < 60 ? alt + " Min." : Math.round(alt / 60) + " Std.") + ")" : ""), alt == null || alt > 120 ? "t-warn" : "")}<div class="mut" style="font-size:13px">läuft alle 15 Minuten, auch wenn deine Geräte aus sind</div>
${zeile("Gesundheitscheck", g ? (g.ok ? "✅ alles in Ordnung" : "⚠️ " + pl(g.checks.filter((c) => !c.ok).length, "Problem", "Probleme")) : "noch nicht gelaufen", g && !g.ok ? "t-warn" : "")}
${u === undefined ? "" : zeile("Systeme", !u ? "Überwachung nicht eingerichtet" : !ziele.length ? "–" : down ? "⚠️ " + down + " von " + ziele.length + " nicht erreichbar" : "✅ alle " + ziele.length + " erreichbar", down ? "t-bad" : "")}
${mail ? zeile("E-Mail", (mail[0] === "ok" ? "✅ " : mail[0] === "mut" ? "" : "⚠️ ") + esc(mail[1]), mail[0] === "bad" ? "t-bad" : mail[0] === "warn" ? "t-warn" : "") : ""}
${zeile("Offene Vorgänge", open.length ? open.length + (dr ? " · " + dr + " dringend" : "") : "keine", dr ? "t-bad" : "")}
<div class="mut" style="font-size:13px" id="agStand">Stand ${agTime(AGENT.at)}${laedt ? " · wird aktualisiert …" : ""}</div></div>`;
}
function agentPaint(msg, laedt) {
  const st = AGENT.status;
  const s = st.einstellungen;
  const open = AGENT.items;
  const lv = Object.entries(st.bereiche)
    .map(([k, a]) => `<div class="row" style="align-items:center"><label for="agLv-${k}" style="flex:1;min-width:120px">${esc(a.name)}</label><select id="agLv-${k}" data-k="${k}" style="flex:2">${st.stufen.slice(0, a.max + 1).map((n, i) => `<option value="${i}"${i === s.levels[k] ? " selected" : ""}>${i} · ${esc(n)}</option>`).join("")}</select></div>`)
    .join("");
  const q = st.kontingent || {},
    gz = q.grenzen || {};
  const conf = AGENT.confirm;
  const e = st.email;
  const mailAuf = !!(e && (!e.bereit || e.widerrufen || !e.verbunden || e.fehler)) || conf === "googleAus";
  const u = st.ueberwachung;
  const webAuf = !!((u && (u.ziele || []).some((x) => x.ok === false)) || (st.webseite && !st.webseite.url));
  const G = agGruppen(open);
  const kontingent = `<div id="agQuota"><div class="kv"><span>Anfragen heute</span><b>${q.req || 0} von ${gz.anfragen || "–"}</b></div>${agBar(q.req, gz.anfragen)}<div class="mut" style="font-size:13px">Eigene Nutzungsgrenze (${gz.anfragen || "–"}) liegt weit unter dem kostenlosen Kontingent (${gz.kostenlos || 100000} je Tag).</div><div class="kv"><span>Schreibvorgänge heute</span><b>${q.writes || 0}${gz.schreiben ? " von " + gz.schreiben : ""}</b></div>${gz.schreiben ? agBar(q.writes, gz.schreiben) : ""}<div class="kv"><span>Agentenläufe heute</span><b>${q.runs || 0}</b></div><div class="kv"><span>Ausgeführte Aktionen heute</span><b>${q.exec || 0}</b></div><p class="mut" style="font-size:13px">Der Agent hält weit vor dem kostenlosen Kontingent selbst an. Keine Kosten.</p></div>`;
  sheet(`<h1>Hintergrund-Agent</h1>${msg ? `<div class="card rec">${esc(msg)}</div>` : ""}${AGENT.error ? `<div class="card rec warn">Letzter Abruf fehlgeschlagen: ${esc(AGENT.error)} – angezeigt wird der zuletzt bekannte Stand.</div>` : ""}
${agentOverview(st, laedt)}
${conf === "notausAus" ? `<div class="card rec warn" id="agConfirm"><b>Agent wieder einschalten?</b><p>Aufgaben laufen wieder; Aktionen nur im Rahmen deiner Stufen.</p><div class="row"><button class="p" data-a="agNotaus" data-v="aus">Ja, einschalten</button><button data-a="agCancel">Abbrechen</button></div></div>` : `<button class="${s.notaus ? "p" : "danger"}" id="agNotausBtn" data-a="agNotaus" data-v="${s.notaus ? "frage" : "ein"}" style="width:100%">${s.notaus ? "Agent wieder einschalten" : "⏹ Not-Aus: alles sofort anhalten"}</button>`}
${agentKsHtml(open)}
<h2>Eingang${open.length ? " (" + open.length + ")" : ""}</h2>${open.length ? agEingangHtml(G) : `<p class="mut" id="agEmpty">Nichts zu entscheiden.</p>`}
<h2>Bereiche</h2>
${agGrp("agUeb", "pulse", "tuerkis", "Überwachung", "Erreichbarkeit, Webseiten-Prüfung", `${agentWebHtml(u)}${agentWebseiteHtml(st.webseite)}`, webAuf)}
${e ? agGrp("agMail", "mail", "blau", "E-Mail-Verbindung", mailAuf ? "Aufmerksamkeit nötig" : "nur Kopfzeilen lesen", agentEmailHtml(e, conf), mailAuf) : ""}
${agGrp("agStufen", "shield", "violett", "Autonomiestufen", "was der Agent selbst tun darf", `<details class="agd"><summary class="mut">Was bedeuten die Stufen?</summary><p class="mut">0 Aus · 1 Beobachten (nur lesen) · 2 Vorbereiten (Entwürfe, keine Außenwirkung) · 3 Ausführen nach deiner Freigabe · 4 selbstständig nach Regeln (nur interne Vorgänge, nie aus externen Quellen). Auf keiner Stufe erlaubt (dauerhaft): E-Mails senden, auf Instagram veröffentlichen, Kommentare oder Nachrichten beantworten, folgen oder liken, Zahlungen, Verträge, kostenpflichtige Dienste, Änderungen an externen Konten.</p></details>${st.stufenGrenze < 4 ? `<p class="mut">Derzeit auf dem Server freigegeben: höchstens Stufe ${st.stufenGrenze} (${esc(st.stufen[st.stufenGrenze])}).</p>` : ""}${lv}
${conf && conf.startsWith("stufe:") ? `<div class="card rec warn" id="agConfirm"><b>Stufe erhöhen?</b><p>${esc(conf.slice(6))}</p><div class="row"><button class="p" data-a="agLevels" data-v="ok">Ja, übernehmen</button><button data-a="agCancel">Abbrechen</button></div></div>` : `<button data-a="agLevels">Stufen speichern</button>`}`, !!(conf && conf.startsWith("stufe:")))}
${typeof auftraegeHtml === "function" && st.auftraege !== undefined ? agGrp("agAuftraege", "tasks", "blau", "Aufträge", st.auftraege ? (st.auftraege.offen ? st.auftraege.offen + " offen" : "keine offenen") + " · zentrale Warteschlange" : "Agent ohne Warteschlange", auftraegeHtml()) : ""}
${typeof zusammenfassungHtml === "function" && st.auftraege !== undefined ? agGrp("agZusammen", "lock", "violett", "Zusammenfassung", !AUF.zf ? "für den Agenten" : !AUF.zf.aktiv ? "für den Agenten · Übertragung aus" : AUF.zf.an ? "für den Agenten · freigegeben" : "für den Agenten · nicht freigegeben", zusammenfassungHtml()) : ""}
${agGrp("agKont", "chart", "gold", "Kontingente", (q.req || 0) + " Anfragen heute · kostenlos", kontingent)}
${agGrp("agProt", "info", "grau", "Protokoll", "chronologisch, mit Ergebnis", `<button data-a="agLog">Protokoll laden</button><div id="agLogBox"></div>${AGENT.recent.length ? `<h2>Zuletzt erledigt</h2><div class="lgrp">` + AGENT.recent.slice(0, 10).map((i) => `<div class="logrow"><span class="mut">${agTime(i.updated)}</span><span>${esc(i.titel)}</span><span class="chip">${esc(i.status)}</span>${i.grund ? `<span class="mut">${esc(i.grund)}</span>` : ""}</div>`).join("") + "</div>" : ""}`)}
<button data-a="close">Schließen</button>`);
  if (AG_LOG.list.length && $("#agLogBox")) agentLogPaint(); // geladenes Protokoll bleibt beim Neuzeichnen erhalten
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
  return `<div class="card${e.fehler ? " rec warn" : ""}" id="agMail"><div class="mut">E-Mail: ${e.fehler ? "⚠️" : "✅"} verbunden seit ${agTime(e.seit)} · nur Kopfzeilen · letzter erfolgreicher Abruf ${e.letzterAbruf ? agTime(e.letzterAbruf) : e.fehler ? "unbekannt" : "noch keiner"}</div>${fehl}${e.fehler ? agentLimitedUseHtml() : `<details class="agd" id="agPrivacy"><summary class="mut">Datenschutz (Google API Services User Data Policy)</summary>${agentLimitedUseHtml()}</details>`}${
    conf === "googleAus"
      ? `<div class="card rec warn" id="agConfirm"><b>Google trennen?</b><p>Die Berechtigung wird bei Google widerrufen und der gespeicherte Zugang gelöscht; neue E-Mails werden nicht mehr eingeordnet.</p><div class="row"><button class="danger" data-a="agGoogleAus" data-v="ok">Ja, trennen</button><button data-a="agCancel">Abbrechen</button></div></div>`
      : `<button data-a="agGoogleAus" style="width:100%">Google trennen</button>`
  }</div>`;
}
/* Webseite (ab Agent 1.4.0): Adresse trägt nur der Gründer ein; tägliche, schonende Prüfung; beim Domainwechsel nur die
   Adresse ändern (Verlauf bleibt). Ältere Agenten liefern das Feld nicht – dann keine Karte. Der Agent ändert die Webseite nie. */
const AG_WEB_BEFUND = { kein_hsts: "HSTS fehlt", kein_nosniff: "nosniff fehlt", kein_rahmenschutz: "Einbettungsschutz fehlt", keine_referrer_policy: "Referrer-Policy fehlt", keine_csp: "Content-Security-Policy fehlt", http_ohne_weiterleitung: "http ohne Umleitung auf https", gemischte_inhalte: "unverschlüsselte Inhalte" };
function agentWebseiteHtml(w) {
  if (!w) return "";
  const p = w.pruefung;
  const zeile = p
    ? `<div class="mut" id="agWebPruef">Letzte Prüfung ${agTime(p.at)}: ${p.sicherheit.length ? "🔒 " + pl(p.sicherheit.length, "Sicherheitshinweis", "Sicherheitshinweise") : "🔒 Sicherheit ok"} · ${p.defekt && p.defekt.length ? "⚠️ " + pl(p.defekt.length, "defekter Link", "defekte Links") : "🔗 " + (p.links || 0) + " Links ok"} · ${(p.inhalt || []).length + (p.technik || []).length} Verbesserungsvorschläge${p.hauptadresse ? ` · <b>Seite nennt ${esc(p.hauptadresse.host)} als Hauptadresse</b>` : ""}${p.sicherheit.length ? `<br>${p.sicherheit.map((c) => esc(AG_WEB_BEFUND[c] || c)).join(" · ")}` : ""}</div>`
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
/* Nur Ansichtszustand geändert (Bestätigung zeigen/abbrechen): sofort aus dem bekannten Stand zeichnen, ohne Abruf (ab 2.36) */
function agentLocal(msg = "") {
  if (!AGENT.status) return agentSheet(msg);
  AG_SEQ++; // ein noch laufender Abruf zeichnet danach nicht mehr darüber
  agentPaint(msg, false);
}
async function agentAction(a, id, b) {
  if (a === "agent") return (AG_LOG = { list: [], n: 30, max: 200 }), agentSheet();
  if (a === "agCancel") return (AGENT.confirm = null), agentLocal();
  if (/^ag(Auf|Zf|Push)/.test(a) && typeof auftragAction === "function") return auftragAction(a, id, b);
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
      // gleich gemeldete Hinweise ohne Aktion mit erledigen bzw. verschieben (nie Vorgänge mit Aktion)
      for (const oid of String(b.dataset.ids || "").split(",").filter((x) => x && x !== id)) {
        const o = AGENT.items.find((x) => x.id === oid && !x.action && !x.extern);
        if (o) await agentCall("entscheiden", { id: oid, entscheidung: b.dataset.v, hash: o.hash }).catch(() => null);
      }
      toast(r.status === "freigegeben" ? "Freigegeben – wird beim nächsten Lauf ausgeführt" : r.status === "erledigt" ? "Erledigt" : r.status === "abgelehnt" ? "Abgelehnt" : "Auf später verschoben");
      return agentSheet();
    }
    if (a === "agNotaus") {
      if (b.dataset.v === "frage") return (AGENT.confirm = "notausAus"), agentLocal();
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
        return agentLocal();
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
      if (b.dataset.v !== "ok") return (AGENT.confirm = "googleAus"), agentLocal();
      const r = await act("agent.google", "gruender", () => agentCall("google/trennen"));
      AGENT.confirm = null;
      return agentSheet(!r || !r.getrennt ? "Es war kein Zugang gespeichert." : r.widerrufen ? "Google getrennt – Berechtigung bei Google widerrufen und gespeicherter Zugang gelöscht." : "Gespeicherter Zugang gelöscht, aber der Widerruf bei Google wurde nicht bestätigt. " + (r.hinweis || ""));
    }
    if (a === "agLog") {
      const r = await agentCall("protokoll", { max: 200 });
      AG_LOG = { list: (r.eintraege || []).slice().sort((x, y) => (y.at || 0) - (x.at || 0)), n: 30, max: 200 };
      return agentLogPaint();
    }
    if (a === "agLogMore") {
      AG_LOG.n += 30;
      // ab 2.36: sind alle geladenen Einträge sichtbar und gibt es womöglich ältere, einmal mehr abrufen (Server: höchstens 500, 30 Tage)
      if (AG_LOG.n >= AG_LOG.list.length && AG_LOG.list.length >= AG_LOG.max && AG_LOG.max < 500) {
        const r = await agentCall("protokoll", { max: 500 });
        AG_LOG = { list: (r.eintraege || []).slice().sort((x, y) => (y.at || 0) - (x.at || 0)), n: AG_LOG.n, max: 500 };
      }
      return agentLogPaint();
    }
  } catch (err) {
    AGENT.confirm = null;
    return agentSheet(err.status === 409 ? "Inzwischen geändert – bitte erneut ansehen" : err.message);
  }
}
/* Protokoll: neueste zuerst, Ergebnis farbig (Erfolg, Warnung, Fehler); ältere Einträge auf Tippen (ab 2.36) */
let AG_LOG = { list: [], n: 30, max: 200 };
function agLogArt(e) {
  const t = (String(e.art || "") + " " + String(e.ergebnis || "") + " " + String(e.was || "")).toLowerCase();
  if (/fehler|fehlgeschlagen|abgewiesen|gesperrt|untersagt|verboten|error/.test(t)) return ["bad", "Fehler/abgewiesen"];
  if (/warn|verzögert|später|übersprungen|langsam|teilweise/.test(t)) return ["warn", "Warnung"];
  if (/ok|erledigt|erfolg|ausgeführt|freigegeben|gespeichert|abgerufen|aktualisiert/.test(t)) return ["ok", "Erfolg"];
  return ["mut", "Info"];
}
function agentLogPaint() {
  const box = $("#agLogBox");
  if (!box) return;
  const L = AG_LOG.list;
  box.innerHTML = L.length
    ? `<div class="lgrp">${L.slice(0, AG_LOG.n)
        .map((e) => {
          const [k, n] = agLogArt(e);
          return `<div class="logrow lg-${k}"><span class="mut">${agTime(e.at)}</span><span><b>${esc(e.was || e.art || "")}</b>${e.ergebnis ? " · " + esc(e.ergebnis) : ""}${e.grund ? ` <span class="mut">(${esc(e.grund)})</span>` : ""}</span><span class="chip">${esc(n)} · ${esc(e.art || "")}${e.wer ? " · " + esc(e.wer) : ""}</span></div>`;
        })
        .join("")}</div>${L.length > AG_LOG.n || (L.length >= AG_LOG.max && AG_LOG.max < 500) ? `<button class="s" data-a="agLogMore" style="width:100%">Ältere Einträge anzeigen${L.length > AG_LOG.n ? " (" + (L.length - AG_LOG.n) + ")" : ""}</button>` : ""}`
    : '<p class="mut">Noch keine Einträge.</p>';
}
/* Start und regelmäßig, solange die App offen ist */
if (agentUrl()) {
  setTimeout(() => agentRefresh().then(() => typeof render === "function" && tab === "home" && render()).catch(() => {}), 2500);
  setInterval(() => document.visibilityState === "visible" && agentRefresh().catch(() => {}), 5 * 60e3);
}
