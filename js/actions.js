/* Freigabelogik und Aktionsprotokoll
   Grundlage für spätere selbstständige Arbeit: Jede Handlung der Management AI hat eine feste Stufe.
   Stufe 0: automatisch · Stufe 1: automatisch mit Rückgängig-Punkt · Stufe 2: nur nach Freigabe des Gründers
   Stufe 3: nie automatisch (Geschäftsentscheidungen, Zahlungen, Preise, Produktivsysteme) – die App lehnt ab.
   Das Protokoll liegt nur auf dem Gerät (enthält keine Inhalte, nur Art, Zeitpunkt, Ergebnis). */
const POLICY = {
  "snapshot.auto": { lvl: 0, n: "Automatischer Sicherungspunkt" },
  "studio.autoDraft": { lvl: 0, n: "Instagram-Entwurf aus bestätigten Fakten vorbereiten" },
  "studio.kiDraft": { lvl: 0, n: "Instagram-Entwürfe für freie Termine der nächsten 10 Tage mit der eigenen KI schreiben (nur Entwürfe, höchstens einmal täglich, im Studio abschaltbar)" },
  "studio.kiVergleich": { lvl: 0, n: "Vergleichstext der eigenen KI zu einem Claude-Entwurf schreiben (wird nicht als Beitrag angelegt, höchstens einmal je Woche)" },
  "kpi.fetch": { lvl: 0, n: "Kennzahlen aus der Verwaltung abrufen (nur lesend)" },
  "sync.run": { lvl: 1, n: "Geräte synchronisieren (mit Rückgängig-Punkt)" },
  "sync.pair": { lvl: 2, n: "Gerät koppeln (Prüfzahl bestätigt) oder Synchronisierung einrichten" },
  "agent.decide": { lvl: 2, n: "Vorgang des Hintergrund-Agenten freigeben, ablehnen oder verschieben" },
  "agent.notaus": { lvl: 2, n: "Not-Aus des Hintergrund-Agenten schalten" },
  "agent.google": { lvl: 2, n: "Google-Postfach mit dem Hintergrund-Agenten verbinden oder trennen (nur Kopfzeilen lesen)" },
  "agent.levels": { lvl: 2, n: "Autonomiestufen des Hintergrund-Agenten ändern" },
  "agent.auftrag_abbrechen": { lvl: 2, n: "Auftrag der gemeinsamen Auftragswarteschlange abbrechen" },
  "agent.claude_koppeln": { lvl: 2, n: "Claude-Postfach mit dem Hintergrund-Agenten koppeln (nur Prüfsumme, nie das Token)" },
  "agent.zf_widerrufen": { lvl: 2, n: "Freigabe der Zusammenfassung widerrufen und gespeicherte Zusammenfassung löschen" },
  "agent.zf_freigeben": { lvl: 2, n: "Zusammenfassung (nur Kategorien und Zahlen) an den Hintergrund-Agenten freigeben – nur nach ausdrücklicher Bestätigung" },
  "agent.push_an": { lvl: 2, n: "Benachrichtigungen des Hintergrund-Agenten auf diesem Gerät einschalten (ohne Inhalte; nur wenn beim Agenten freigegeben)" },
  "agent.push_aus": { lvl: 0, n: "Benachrichtigungen des Hintergrund-Agenten ausschalten" },
  "agent.zf_senden": { lvl: 0, n: "Freigegebene Zusammenfassung übertragen (nur mit gültiger Freigabe des Gründers, höchstens alle 12 Stunden)" },
  "agent.auftrag_app": { lvl: 0, n: "App-Aufträge des Hintergrund-Agenten ausführen (nur auf dem Gerät; Rückmeldung nur Status und Anzahl)" },
  "agent.webseite": { lvl: 2, n: "Adresse der eigenen Webseite für die Prüfung durch den Hintergrund-Agenten eintragen oder ändern" },
  "sync.rotate": { lvl: 2, n: "Synchronisierungs-Schlüssel erneuern und alten Tresor sperren" },
  "grant.manage": { lvl: 2, n: "Berechtigungen erteilen oder widerrufen" },
  "task.setup": { lvl: 2, n: "Aufgaben-Kanal für geplante KI-Aufgaben einrichten" },
  "task.publish": { lvl: 1, n: "Auftrag mit öffentlichen Fakten für die geplante KI-Aufgabe bereitstellen" },
  "repair.technik": { lvl: 0, n: "Technische Selbstreparatur ohne Datenänderung (hängende Synchronisierung zurücksetzen, veraltete Offline-Speicher entfernen)" },
  "repair.auto": { lvl: 1, n: "Eindeutige Datenfehler reparieren (verwaiste Verweise, ungültige Fristen)" },
  "ai.tasks": { lvl: 2, n: "Aufgaben aus einer KI-Antwort anlegen" },
  "task.fetch": { lvl: 0, n: "Ergebnisse der geplanten KI-Aufgabe als Entwürfe übernehmen" },
  "measure.start": { lvl: 2, n: "Maßnahme starten" },
  "post.approve": { lvl: 2, n: "Instagram-Beitrag freigeben (nur durch dich, nie automatisch)" },
  "post.markPublished": { lvl: 2, n: "Beitrag als von dir veröffentlicht markieren (du veröffentlichst selbst in Instagram)" },
  // Sicherheits- und Autonomierichtlinie (03.12.2026, docs/RICHTLINIE-AUTONOMIE.md): dauerhaft untersagt, unabhängig von
  // Stufe, Berechtigung oder Freigabe. Die App bereitet Inhalte nur vor; die abschließende Handlung macht der Gründer selbst.
  "post.publish": { lvl: 3, n: "Instagram-Beitrag, Reel oder Story selbst veröffentlichen", never: true },
  "post.publishUnapproved": { lvl: 3, n: "Nicht freigegebenen Beitrag veröffentlichen", never: true },
  "email.send": { lvl: 3, n: "E-Mail selbst versenden", never: true },
  "social.reply": { lvl: 3, n: "Kommentare oder Direktnachrichten beantworten oder versenden", never: true },
  "social.engage": { lvl: 3, n: "Anderen Konten folgen oder Beiträge liken", never: true },
  "contract.sign": { lvl: 3, n: "Verträge abschließen", never: true },
  "account.change": { lvl: 3, n: "Externe Kontoeinstellungen oder Zugriffsrechte ändern", never: true },
  "price.change": { lvl: 3, n: "Preise festlegen oder ändern" },
  "payment.trigger": { lvl: 3, n: "Zahlungen oder Erstattungen auslösen" },
  "bank.connect": { lvl: 3, n: "Bankzugang oder Kontoverbindung einrichten" },
  "fin.entwurf": { lvl: 0, n: "Finanz-Entwurf aus E-Mail-Kopfzeilen anlegen (nur Entwurf; Betrag, Nummer, Status und Frist unbekannt)" },
  "fin.edit": { lvl: 2, n: "Finanzeintrag erfassen, ändern oder löschen" },
  "dec.edit": { lvl: 2, n: "Entscheidungsvorlage anlegen, ändern, festhalten oder auswerten (nur durch dich)" },
  "fin.import": { lvl: 2, n: "Kontoauszug (CSV) auf dem Gerät einlesen" },
  "ads.paid": { lvl: 3, n: "Bezahlte Werbung starten" },
  "prod.write": { lvl: 3, n: "Produktive Vivalink-Datenbank oder -App ändern" },
  "service.paid": { lvl: 3, n: "Kostenpflichtigen Dienst aktivieren" },
  "chat.task.add": { lvl: 1, n: "Aufgabe aus dem KI-Chat anlegen (mit Rückgängig)" },
  "chat.task.done": { lvl: 1, n: "Aufgabe aus dem KI-Chat abhaken (mit Rückgängig)" },
  "chat.drafts": { lvl: 1, n: "Instagram-Entwürfe aus dem KI-Chat vorbereiten (nur Entwürfe, mit Rückgängig)" },
  "chat.memory": { lvl: 2, n: "Information aus dem KI-Chat ins Gedächtnis übernehmen" },
  "incident.report": { lvl: 0, n: "Schwere technische Störung an Claude melden (nur technische Angaben, höchstens 3 je Woche)" },
  "incident.reparatur": { lvl: 0, n: "Sicheres Reparaturverfahren bei technischer Störung (erneut versuchen, erneut speichern) mit Wirkungsprüfung, höchstens 2 je Störung in 24 h" },
  "incident.ki": { lvl: 0, n: "Technische Störung durch den eigenen KI-Worker analysieren (nur technische Angaben, höchstens 3 je Tag)" },
  "claude.schalter": { lvl: 2, n: "Claude-Anbindung ab- oder einschalten (nur durch dich; schränkt nur ein)" },
  "selbst.schalter": { lvl: 2, n: "Eigenen Korrekturablauf oder eigene Internetrecherche ein- oder ausschalten (nur durch dich)" },
  "chat.measure": { lvl: 1, n: "Empfehlung aus dem KI-Chat als Maßnahme mit Erfolgskontrolle anlegen (mit Rückgängig)" },
  "chat.task.delete": { lvl: 2, n: "Aufgabe aus dem KI-Chat löschen" },
  "chat.delete": { lvl: 2, n: "Chat löschen" },
  "ki.settings": { lvl: 2, n: "KI-Einstellungen und Datenfreigaben ändern" },
  "voice.start": { lvl: 2, n: "Sprachmodus starten (Mikrofon)" },
  "voice.stop": { lvl: 0, n: "Sprachmodus beenden" },
  "voice.mode": { lvl: 0, n: "Sprachmodus: Wechsel der Spracherkennung" },
  "ki.profile": { lvl: 2, n: "Unternehmensprofil für die KI speichern oder freigeben" },
  "ki.playbook": { lvl: 2, n: "Vivalink-Playbook für die KI freigeben" },
  "memory.delete": { lvl: 2, n: "Gedächtniseintrag löschen" },
  // ab 2.37: vorbereitete Lösung (neue Fristen, Prioritäten, Ergänzung aus bestätigtem Wissen) – nur durch dich, mit Rückgängig-Punkt
  "plan.apply": { lvl: 2, n: "Vorbereitete Lösung übernehmen (interne Daten, mit Rückgängig-Punkt)" },
  // ab 2.50: Arbeitspaket mit EINER Bestätigung übernehmen – bündelt nur „measure.start“ und „dec.edit“ (beide Stufe 2,
  // nur durch dich); keine Kategorie-Freigabe, daher nie automatisch; nichts mit Außenwirkung
  "paket.uebernehmen": { lvl: 2, n: "Arbeitspaket übernehmen: Maßnahme mit Erfolgskontrolle und ggf. Entscheidungsvorlage anlegen (interne Entwürfe, mit Rückgängig-Punkt)" },
  // ab 2.39: Management-Lauf (js/lauf.js) – analysiert und führt nur Stufe 0/1 aus; Fähigkeitenkatalog js/faehig.js
  "lauf.run": { lvl: 0, n: "Management-Lauf: Lage erfassen, analysieren, erlaubte Arbeiten erledigen, Rest vorbereiten, Ergebnis prüfen" },
  "studio.check": { lvl: 1, n: "Unbelegte oder veraltete Instagram-Entwürfe zur Prüfung markieren (nichts wird gelöscht)" },
  "plan.link": { lvl: 1, n: "Hinweise mit passenden vorhandenen Aufgaben verknüpfen" },
  // ab 2.44: Kategorie-Freigaben – Stufe 2; automatisch nur mit einer aktiven Freigabe der jeweiligen Kategorie (js/autonomy.js)
  "kat.fristen": { lvl: 2, n: "Kategorie „Fristen und Prioritäten ordnen“ selbst übernehmen" },
  "kat.wissen": { lvl: 2, n: "Kategorie „Gedächtnis und Markenprofil aus bestätigten Einträgen ergänzen“ selbst übernehmen" },
  "kat.widerspruch": { lvl: 2, n: "Kategorie „Veraltete Gedächtnis-Dubletten ersetzen“ selbst übernehmen" },
  "kat.entwuerfe": { lvl: 2, n: "Kategorie „Unveröffentlichte Instagram-Entwürfe aufräumen“ selbst übernehmen" },
  // ab 2.67: Arbeitspakete ohne Außenwirkung (höchstens 2/Woche, 30 Tage) – Bearbeitungsschritte einzeln protokolliert
  "kat.pakete": { lvl: 2, n: "Kategorie „Arbeitspakete ohne Außenwirkung übernehmen“ selbst übernehmen" },
  "paket.schritt": { lvl: 0, n: "Arbeitspaket: Bearbeitungsschritt protokollieren (übernommen, bearbeitet, fertig, wartet)" },
};
const LVL = ["automatisch", "automatisch mit Rückgängig-Punkt", "nur nach deiner Freigabe", "nie automatisch"];
let ACTIONS = [];
const ACT_MAX = 300;
async function loadActions() {
  const l = await kvGet("actions");
  if (Array.isArray(l)) ACTIONS = l.concat(ACTIONS).slice(-ACT_MAX);
}
/* Darf diese Handlung ausgeführt werden? by: "auto" (App selbst) oder "gruender" (bewusste Bedienung) */
function mayRun(name, by = "auto") {
  const p = POLICY[name];
  if (!p) return { ok: false, why: "Unbekannte Handlung – aus Sicherheitsgründen abgelehnt" };
  if (p.never) return { ok: false, never: true, why: "Dauerhaft untersagt (Richtlinie des Gründers): " + p.n };
  if (p.lvl >= 3) return { ok: false, why: "Stufe 3 (" + LVL[3] + "): " + p.n };
  if (p.lvl === 2 && by !== "gruender") {
    // Automatisch nur mit aktiver, befristeter und begrenzter Berechtigung des Gründers (js/autonomy.js)
    const g = by === "auto" && typeof grantAllows === "function" ? grantAllows(name) : { ok: false, why: "Stufe 2: braucht deine Freigabe" };
    return g.ok ? { ok: true, grant: g.g.id } : { ok: false, why: g.why };
  }
  return { ok: true };
}
function logAction(name, by, ok, detail, grant) {
  const p = POLICY[name] || { lvl: 3 };
  ACTIONS.push({ at: Date.now(), name, lvl: p.lvl, by, ok, detail: redact(detail || "").slice(0, 160), ...(grant ? { grant } : {}) });
  if (ACTIONS.length > ACT_MAX) ACTIONS = ACTIONS.slice(-ACT_MAX);
  kvPut("actions", ACTIONS);
}
/* Führt eine Handlung nur aus, wenn die Freigabelogik sie erlaubt – und protokolliert beides. */
const GRANT_PENDING = {};
async function act(name, by, fn) {
  const m = mayRun(name, by);
  if (!m.ok) {
    logAction(name, by, false, "abgelehnt: " + m.why);
    return { ok: false, refused: true, error: m.why };
  }
  // Nutzung einer Berechtigung sofort vormerken (verhindert Überschreiten des Limits bei gleichzeitigen Abläufen)
  if (m.grant) GRANT_PENDING[m.grant] = (GRANT_PENDING[m.grant] || 0) + 1;
  try {
    const r = await fn();
    logAction(name, by, !(r && r.ok === false), (m.grant ? "mit Berechtigung: " : "") + (r && r.detail ? r.detail : ""), m.grant);
    return r;
  } catch (e) {
    logAction(name, by, false, e.message, m.grant);
    // ab 2.46: fehlgeschlagene interne Aktion als Fehlerkennung für den Fehlerkreislauf (nur Aktionsname und Fehlerart)
    if (typeof logEvent === "function") logEvent("error", "aktion.fehler", name + ": " + ((e && (e.message || e.name)) || "ohne Meldung"));
    throw e;
  } finally {
    if (m.grant) GRANT_PENDING[m.grant]--;
  }
}

/* ---------- Veröffentlichungsschutz (manuell heute, automatisch später – gleiche Regeln) ---------- */
/* Ein Beitrag kann nur einmal veröffentlicht werden, nur wenn er freigegeben ist und seit der Freigabe unverändert blieb. */
function canPublish(p) {
  if (!p || p.deleted) return { ok: false, why: "Beitrag gelöscht" };
  if (p.status === "veroeffentlicht" || (p.publish && p.publish.state === "erledigt")) return { ok: false, why: "Bereits veröffentlicht – doppelte Veröffentlichung verhindert" };
  if (p.publish && p.publish.state === "laeuft" && Date.now() - p.publish.at < 10 * 60e3) return { ok: false, why: "Veröffentlichung läuft bereits" };
  if (p.demo) return { ok: false, why: "Demo-Beitrag aus der Testversion – wird nie veröffentlicht" };
  if (p.status !== "freigegeben") return { ok: false, why: "Nicht freigegeben – Veröffentlichung nur nach deiner Freigabe" };
  if (p.approvedHash && p.approvedHash !== postHash(p)) return { ok: false, why: "Seit der Freigabe verändert – bitte erneut freigeben" };
  return { ok: true };
}
/* Fingerabdruck des veröffentlichten Inhalts (Text, Folien, Termin) */
const postHash = (p) => JSON.stringify([p.caption, p.hashtags, p.slides, p.type, p.date, p.variant].concat(p.photo && p.photo.consent ? [p.photo.id] : []));
function approvePost(p) {
  p.status = "freigegeben";
  p.approvedAt = Date.now();
  p.approvedHash = postHash(p);
  touch(p);
}
function claimPublish(p, channel) {
  const c = canPublish(p);
  if (!c.ok) return c;
  p.publish = { state: "laeuft", at: Date.now(), channel, key: p.id };
  touch(p);
  return { ok: true };
}
function finishPublish(p, ok, info = {}) {
  if (!p.publish || p.publish.state !== "laeuft") return false;
  if (ok) {
    p.publish = { ...p.publish, state: "erledigt", doneAt: Date.now(), mediaId: info.mediaId || null, permalink: info.permalink || null };
    p.status = "veroeffentlicht";
    p.publishedAt = Date.now();
  } else p.publish = { ...p.publish, state: "fehler", error: redact(info.error || "Fehler").slice(0, 160) };
  touch(p);
  return true;
}
/* Manuelle Veröffentlichung (Teilen) als „veröffentlicht“ festhalten – über dieselben Schutzregeln */
function markPublishedManually(p) {
  const c = claimPublish(p, "manuell");
  if (!c.ok) return c;
  finishPublish(p, true);
  return { ok: true };
}
function actionsHtml() {
  const L = ACTIONS.slice(-20).reverse();
  return `<h2>Aktionsprotokoll</h2><p class="mut">Was die App selbst getan oder abgelehnt hat (Stufen: 0 automatisch · 1 mit Rückgängig-Punkt · 2 nur nach Freigabe · 3 nie automatisch).</p>${
    L.length ? L.map((a) => `<div class="card ${a.ok ? "" : "rec warn"}" data-action="${esc(a.name)}"><div class="row sp"><b>${esc((POLICY[a.name] || {}).n || a.name)}</b><span class="mut">${new Date(a.at).toLocaleString("de-DE")}</span></div><div class="mut">Stufe ${a.lvl} · ${a.by === "gruender" ? "durch dich" : "automatisch"} · ${a.ok ? "ausgeführt" : "nicht ausgeführt"}${a.detail ? " · " + esc(a.detail) : ""}</div></div>`).join("") : '<p class="mut">Noch keine Einträge.</p>'
  }`;
}
