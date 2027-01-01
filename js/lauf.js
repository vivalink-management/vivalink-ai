/* ab 2.39.0: Management-Lauf – der KI-Chat handelt statt nur zu antworten
   Warum: Im Praxistest („Erledige alles, was du selbstständig erledigen kannst …“) wiederholte die KI nur die bestehenden
   Aufgaben und empfahl dem Gründer, selbst anzufangen. Ursache: Der Chat hatte keinen Weg, vorhandene erlaubte Funktionen
   (Reparatur, Entwürfe, vorbereitete Lösungen, Agent-Prüfung) tatsächlich auszulösen – er konnte nur Text erzeugen.
   Jetzt führt ein Arbeitsauftrag im Chat einen festen, nachvollziehbaren Kreislauf aus:
     Erfassen → Analysieren → Priorisieren → Berechtigung prüfen (act/mayRun, Fähigkeitenkatalog) → Ausführen oder
     Vorbereiten → Ergebnis am Datenstand prüfen → Lernen (Protokoll, Lernnotiz) → Bericht.
   Ausgeführt wird NUR, was die Richtlinie ohne Rückfrage erlaubt (Stufe 0/1, jeweils mit Rückgängig). Alles mit Stufe 2
   wird vollständig vorbereitet und mit EINEM Tipp übernommen (Rückgängig-Punkt). Stufe 3 wird nie ausgeführt.
   Das Sprachmodell entscheidet hier nichts: Kein Text des Modells löst eine Handlung aus, der Bericht entsteht aus dem
   tatsächlichen Datenstand. Schutz gegen Wiederholung: gleicher Datenstand innerhalb von 10 Minuten → kein zweiter Lauf,
   keine doppelten Entwürfe oder Verknüpfungen; ein Lauf ohne neue Arbeit erzeugt keine Aufgaben. */

const LAUF_RE = [
  // „Erledige alles, was du (selbstständig) kannst“, „Kümmere dich um …“, „Arbeite die offenen Punkte ab“
  /\b(erledige|erledigst|übernimm|übernimmst|kümmere dich|kümmer dich|arbeite|arbeitest|bearbeite|mach|mache|führe|setze|setz|löse|räum|räume)\b[^?]{0,80}\b(alles|alle|was du|was ihr|selbst|selbstständig|selbständig|eigenständig|möglich|offene[n]?|problem(e)?|punkte|baustellen|ab\b|um\b|durch\b)/i,
  // „Analysiere … und erledige / bereite … vor / löse …“
  /\b(analysiere|prüfe|untersuche|schau dir)\b[^?]{0,160}\b(erledige|erledigen|löse|lösen|bereite[^.?]{0,60}vor|vorbereiten|setze[^.?]{0,40}um|umsetzen|kümmere)/i,
  // „Kannst du alles erledigen, was …“ (höfliche Bitte = Auftrag)
  /^(bitte\s+)?(kannst|könntest|würdest) du (bitte )?(alles|die offenen|alle)\b[^?]{0,80}\b(erledigen|abarbeiten|übernehmen|lösen)/i,
  /\b(management-?lauf|arbeitslauf)\b/i,
];
// ab 2.43: Fragen nach dem, was ich erledigen KÖNNTE („Welche davon kannst du selbstständig erledigen?“), sind keine
// Arbeitsaufträge – vorher startete „Analysiere … welche davon kannst du erledigen?“ fälschlich den Management-Lauf
const LAUF_FRAGE_NEIN = /\bwelche[rsn]?\b[^?]{0,60}\b(kannst|könntest|würdest|darfst)\s+du\b[^?]{0,100}\?/i;
const LAUF_NEIN = /\b(erledige|mach|mache|führe)\s+(bitte\s+)?(noch\s+)?nicht\b|\b(nicht|nichts|keine?n?)\b[^.?!]{0,30}\b(erledigen|ausführen|ändern|machen|anfassen)\b|\bnur (eine )?(analyse|einschätzung|übersicht|meinung)\b|\bwas würdest du\b|\bwelche[rsn]?\b[^?]{0,40}\bkönntest du\b/i;
function laufFrage(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (LAUF_NEIN.test(t) || LAUF_FRAGE_NEIN.test(t)) return false;
  return LAUF_RE.some((re) => re.test(t));
}
/* ab 2.43: Absicht einer Chat-Nachricht – bestimmt, ob etwas verändert werden darf. Nur Arbeits-, Problemlösungs- und
   Ausführungsaufträge lösen Arbeit aus; Informations-, Analyse- und Fähigkeitsfragen ändern nie etwas. */
const ABSICHT = Object.freeze({
  info: "Informationsfrage – ändert nichts",
  analyse: "strategische Analyse – ändert nichts",
  faehigkeit: "Frage nach meinen Fähigkeiten – ändert nichts",
  recherche: "Rechercheauftrag – vorhandene Ergebnisse zuerst, sonst Recherche über Claude",
  entscheidung: "Entscheidung – triffst nur du",
  problem: "Problemlösungsauftrag – erlaubte Arbeit wird ausgeführt",
  arbeit: "Arbeitsauftrag – erlaubte Arbeit wird ausgeführt",
  ausfuehrung: "Ausführungsauftrag – erlaubte Arbeit wird ausgeführt",
});
function chatAbsicht(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (laufFrage(t)) return /\b(problem\w*|lösung\w*|ursache\w*)\b/i.test(t) ? "problem" : /\b(führe|setze|setz)\b[^?]{0,60}\b(aus|um)\b/i.test(t) ? "ausfuehrung" : "arbeit";
  if (typeof faehigFrage === "function" && faehigFrage(t) && !/\b(maßnahmen|schritte|prioritäten)\b/i.test(t)) return "faehigkeit";
  if (/\b(recherchier\w*|recherche)\b/i.test(t)) return "recherche";
  if (/\b(soll(en)? (ich|wir)|entscheide|entscheidung zwischen)\b/i.test(t)) return "entscheidung";
  if (/\b(analysier\w*|maßnahmen|strateg\w*|prioritäten|wichtigste[nr]?|unternehmenszustand|lage)\b/i.test(t)) return "analyse";
  return "info";
}
const absichtBlock = (a) => ({ k: "hinweis", t: "Verstanden als: " + ABSICHT[a] + "." });

/* ab 2.40: Stufen der Arbeit – nie eine höhere Stufe melden, als belegt ist:
   erkannt → Lösung entwickelt → vorbereitet (freigabebereit) → ausgeführt → Ergebnis geprüft → Wirkung nachgewiesen */
const LAUF_STUFEN = { erkannt: "Problem erkannt", entwickelt: "Lösung entwickelt", vorbereitet: "Lösung vorbereitet", ausgefuehrt: "ausgeführt", geprueft: "ausgeführt, Ergebnis geprüft", wirksam: "Wirkung nachgewiesen" };
const LAUF_GRUPPEN = {
  erledigt: "Tatsächlich erledigt (ausgeführt, Ergebnis geprüft)",
  angefordert: "Angefordert, Ergebnis steht aus",
  entwickelt: "Lösungen entwickelt (Entscheidung bei dir)",
  wirksam: "Wirkung nachgewiesen",
  vorbereitet: "Vorbereitet und freigabebereit",
  wartet: "Wartet auf Informationen von dir",
  technisch: "Technisch nicht möglich",
  nichtErlaubt: "Nicht erlaubt bzw. nur durch dich",
  unnoetig: "Nicht erforderlich",
};
const LAUF_ABSTAND = 10 * 60e3;
let LAUF_BUSY = null;

/* Fingerabdruck des Datenstands (ohne Chat): gleicher Stand → gleiche Arbeit → kein zweiter Lauf */
function laufStand(T = S) {
  const mx = (L) => (L || []).reduce((m, x) => Math.max(m, x.updatedAt || 0), 0);
  // ab 2.45: aktive Kategorie-Freigaben gehören zum Stand – nach dem Einschalten ist neue Arbeit erlaubt, auch wenn sich an den
  // Daten nichts geändert hat (vorher galt ein Lauf direkt nach dem Einschalten als „nichts geändert“)
  return [mx(T.tasks), mx(T.memory), T.studio ? mx(T.studio.posts) : 0, mx(T.metrics), mx(T.fin), (T.tasks || []).length, (T.memory || []).length, T.studio ? T.studio.posts.length : 0, laufFreigabeStand(T)].join(":");
}
function laufFreigabeStand(T = S) {
  const t = today();
  return (T.grants || []).filter((g) => /^kat\./.test(g.action) && !g.revokedAt && g.until >= t).map((g) => g.action + "@" + g.until).sort().join(",");
}
/* Rückblick-Entwurf ohne Beleg für ein durchgeführtes Meetup? (Entwurf ≠ Beleg; Veröffentlichungstag ≠ Meetup-Termin) */
function laufRueckblickUnbelegt(p) {
  if (!p || p.deleted || p.demo || p.status === "veroeffentlicht" || p.status === "abgelehnt") return false;
  const rb = p.auto === "rueckblick" || p.kind === "rueckblick" || /r[üu]ckblick/i.test(p.title || "");
  if (!rb) return false;
  const ref = p.meetupDate || (p.date ? addDays(p.date, -14) : addDays(today(), -30));
  return typeof kxMeetupBelegt === "function" ? !kxMeetupBelegt(ref) : false;
}
/* Veralteter Entwurf: Termin vorbei, nie freigegeben */
const laufVeraltet = (p, t = today()) => p && !p.deleted && !p.demo && p.status === "entwurf" && p.date && p.date < addDays(t, -2);

async function managementLauf(opt = {}, T = S) {
  while (LAUF_BUSY) await LAUF_BUSY.catch(() => {});
  LAUF_BUSY = laufOnce(opt, T);
  try {
    return await LAUF_BUSY;
  } finally {
    LAUF_BUSY = null;
  }
}
async function laufOnce(opt, T) {
  const now = Date.now(),
    t = today();
  const R = { at: now, by: opt.by || "chat", erledigt: [], angefordert: [], entwickelt: [], vorbereitet: [], wartet: [], technisch: [], nichtErlaubt: [], unnoetig: [], pruefung: [], wirksam: [], fehler: [], blockiert: [], notaus: false, wiederholt: false };
  const stand0 = laufStand(T);
  const last = (await kvGet("lauf-last").catch(() => null)) || null;
  // ab 2.46: nach einem technischen Fehler gilt der Wiederholungsschutz nicht – der nächste Lauf setzt die fehlende Arbeit fort
  // (bereits Erledigtes wird nicht doppelt ausgeführt: jeder Schritt leitet seine Arbeit neu aus dem aktuellen Datenstand ab)
  if (!opt.force && last && last.stand === stand0 && now - last.at < LAUF_ABSTAND && !(last.fehler > 0)) {
    R.wiederholt = true;
    R.letzter = last;
  }
  // Not-Aus des Hintergrund-Agenten gilt auch hier: dann nur Analyse und Vorbereitung, keine Ausführung
  R.notaus = laufNotaus();
  FIND_MEMO = null;
  const F0 = findings();
  const ids0 = new Set(F0.map((f) => f.id));
  const tun = !R.notaus && !R.wiederholt;
  const undo = { posts: [], flags: [], links: [] };
  // ab 2.46: jeder Schritt einzeln abgesichert – ein Fehler bricht nicht den ganzen Lauf ab, erscheint mit verständlichem Text
  // (nie leer) und geht als Fehlerkennung „lauf.fehler“ in den Fehlerkreislauf (js/incident.js)
  const schritt = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      const d = fehlerText(e);
      R.fehler.push({ t: name, d });
      if (typeof logEvent === "function") logEvent("error", "lauf.fehler", name + ": " + d);
    }
  };
  if (tun) {
    // 1. Eindeutige Datenfehler (Stufe 1, eigener Rückgängig-Punkt)
    await schritt("Datenreparatur", async () => {
      const rep = typeof findRepairs === "function" ? findRepairs(T) : [];
      if (rep.length) {
        const r = await autoRepair(T);
        if (r && r.ok && r.n) R.erledigt.push({ t: pl(r.n, "Datenfehler", "Datenfehler") + " behoben", d: r.detail || "", pruef: () => findRepairs(T).length === 0 ? "geprüft: keine Datenfehler mehr" : "nicht alle behoben", rueck: "über „Mehr › Daten › Rückgängig“" });
      } else R.unnoetig.push({ t: "Datenreparatur", d: "keine Datenfehler gefunden" });
    });
    // 2. Unbelegte Rückblicke und veraltete Entwürfe zur Prüfung markieren (Stufe 1, nichts wird gelöscht)
    await schritt("Entwürfe prüfen", async () => {
    const kand = T.studio ? livePosts(T).filter((p) => !p.pruefen && (laufRueckblickUnbelegt(p) || laufVeraltet(p, t))) : [];
    if (kand.length) {
      const r = await act("studio.check", "auto", async () => {
        for (const p of kand) {
          p.pruefen = laufRueckblickUnbelegt(p) ? "Rückblick ohne Beleg: Dass das Meetup stattgefunden hat, ist nicht bestätigt (Teilnehmerzahl oder Bestätigung fehlt)." : "Termin " + fmt(p.date) + " ist vorbei, der Entwurf wurde nie freigegeben.";
          touch(p);
          undo.flags.push(p.id);
        }
        return { ok: true, detail: pl(kand.length, "Entwurf", "Entwürfe") + " markiert" };
      });
      if (r && r.ok) R.erledigt.push({ t: pl(kand.length, "Instagram-Entwurf", "Instagram-Entwürfe") + " zur Prüfung markiert", d: kand.map((p) => "„" + str(p.title || "Beitrag", 50) + "“").join(", ") + " – nichts gelöscht oder veröffentlicht.", pruef: () => (kand.every((p) => p.pruefen) ? "geprüft: Markierung gespeichert" : "Markierung fehlt") });
    }
    });
    // 3. Hinweise mit vorhandenen Aufgaben verknüpfen statt neue Aufgaben anzulegen (Stufe 1)
    await schritt("Hinweise verknüpfen", async () => {
    const offen = liveTasks(T).filter((x) => !x.done && !x.fid);
    const paare = [];
    for (const f of F0) {
      if (f.g === "task" || f.dupOf || /^(ms-|sys-|lt-)/.test(f.id)) continue;
      const x = offen.find((y) => !paare.some((p) => p.x === y) && typeof sameIntent === "function" && (sameIntent(y.title, f.title) || sameIntent(y.title, f.action)));
      if (x) paare.push({ x, f });
    }
    if (paare.length) {
      const r = await act("plan.link", "auto", async () => {
        for (const { x, f } of paare) {
          x.fid = f.id;
          touch(x);
          undo.links.push(x.id);
        }
        return { ok: true, detail: pl(paare.length, "Verknüpfung", "Verknüpfungen") };
      });
      if (r && r.ok) R.erledigt.push({ t: pl(paare.length, "Hinweis", "Hinweise") + " mit vorhandenen Aufgaben verknüpft", d: paare.map((p) => "„" + str(p.f.title, 40) + "“ → Aufgabe „" + str(p.x.title, 40) + "“").join("; ") + ". Keine doppelte Aufgabe angelegt.", pruef: () => (paare.every((p) => p.x.fid === p.f.id) ? "geprüft: Verknüpfung gespeichert" : "nicht gespeichert") });
    }
    });
    // 4. Instagram-Entwürfe aus bestätigten Fakten (Stufe 0; nur echte Anlässe, keine erfundenen Termine)
    await schritt("Entwürfe aus Fakten", async () => {
    if (typeof autoDrafts === "function" && T.studio && autoDrafts(T).length) {
      const d = await act("studio.autoDraft", "auto", () => {
        const made = runAutomations(T);
        return { ok: true, made, detail: pl(made.length, "Entwurf", "Entwürfe") };
      });
      const made = (d && d.made) || [];
      for (const p of made) undo.posts.push(p.id);
      if (made.length) R.erledigt.push({ t: pl(made.length, "Instagram-Entwurf", "Instagram-Entwürfe") + " aus bestätigten Fakten angelegt", d: made.map((p) => "„" + p.title + "“").join(", ") + " – nur Entwurf, Freigabe und Veröffentlichung nur durch dich.", pruef: () => (made.every((p) => T.studio.posts.some((y) => y.id === p.id && !y.deleted)) ? "geprüft: Entwürfe gespeichert" : "nicht gespeichert") });
    } else R.unnoetig.push({ t: "Instagram-Entwürfe aus Fakten", d: "kein Anlass mit bestätigten Fakten (Meetup mit Datum und Ort in den nächsten 3 Wochen) ohne Entwurf" });
    });
    // 5. Bekannte Webseiten-Hinweise durch den Hintergrund-Agenten nachprüfen lassen (nur lesend, höchstens alle 12 Std.)
    const AI = typeof AGENT !== "undefined" && AGENT && Array.isArray(AGENT.items) ? AGENT.items.filter((i) => i.status === "offen" && /^Sicherheit der Webseite|Webseite/i.test(i.titel || "")) : [];
    if (AI.length && typeof agentCall === "function" && typeof agentUrl === "function" && agentUrl()) {
      const lw = (await kvGet("lauf-web").catch(() => 0)) || 0;
      if (now - lw > 12 * 3600e3) {
        try {
          // ab 2.40: erst mit Ergebnis als ausgeführt melden – eine Anforderung allein ist keine erledigte Prüfung
          const res = await agentCall("ausfuehren", { job: "webpruefung" });
          await kvPut("lauf-web", now);
          const jb = res && Array.isArray(res.jobs) ? res.jobs.find((j) => j.name === "webpruefung") : null;
          if (jb && jb.ok) R.erledigt.push({ t: "Webseite durch den Hintergrund-Agenten erneut geprüft", d: "Nur lesend. Ergebnis: " + str(jb.text || "ohne Text", 160) + ".", stufe: "geprueft", pruef: () => "geprüft: Ergebnis des Agenten liegt vor" });
          else if (jb) R.technisch.push({ t: "Webseiten-Prüfung durch den Agenten", d: "angefordert, aber ohne Ergebnis abgebrochen" + (jb.art ? " (" + jb.art + ")" : "") + " – nicht als erledigt gezählt." });
          else R.angefordert.push({ t: "Webseiten-Prüfung durch den Agenten", d: (res && res.why ? res.why + " – " : "") + "angefordert; ein Ergebnis liegt noch nicht vor (erscheint im Agent-Eingang). Nicht als erledigt gezählt." });
        } catch (e) {
          R.technisch.push({ t: "Nachprüfung der Webseite durch den Agenten", d: "nicht möglich: " + e.message });
        }
      } else R.unnoetig.push({ t: "Erneute Webseiten-Prüfung", d: "erst vor Kurzem geprüft (höchstens alle 12 Stunden)" });
    }
  }
  // 6. Vorbereiten, was eine Freigabe braucht; Fehlendes benennen; Grenzen ehrlich einordnen
  FIND_MEMO = null;
  const F1 = findings();
  const ph = typeof kxPhase === "function" ? kxPhase(T) : { id: "unbekannt" };
  for (const f of F1.slice(0, 20))
    await schritt("Hinweise einordnen", async () => {
    if (f.dupOf) {
      R.unnoetig.push({ t: f.title, d: "gleiche Ursache wie ein anderer Hinweis – wird dort gelöst" });
      return;
    }
    const P = typeof lsgPlan === "function" ? lsgPlan(f, T) : null;
    const vb = P && P.vb;
    const aussen = f.g === "studio" || /instagram|e-mail|veröffentlich|webseite|squarespace|dns/i.test(f.action);
    if (ph.id === "vor_start" && /einladung|registrier|reaktivier/i.test(f.title + " " + f.action) && !/app/i.test(f.title)) R.unnoetig.push({ t: f.title, d: "vor der Veröffentlichung der Kunden-App nicht nötig (Phasenlogik)" });
    else if (vb && vb.apply) R.vorbereitet.push({ fid: f.id, t: f.title, d: vb.t, label: vb.label });
    else if ((vb && vb.fehlt) || f.wait) R.wartet.push({ t: f.title, d: "es fehlt: " + ((vb && vb.fehlt) || f.wait) });
    else if (KX_LUECKE.test(f.title)) R.wartet.push({ t: f.title, d: "Angaben von dir nötig: " + f.action + (P && P.vorhanden ? " (Aufgabe vorhanden: „" + P.vorhanden.title + "“)" : "") });
    else if (f.g === "studio" && /freigabe/i.test(f.title)) R.nichtErlaubt.push({ t: f.title, d: "Freigeben und veröffentlichen nur durch dich – vorher die Prüfhinweise in Insta beachten." });
    else if (f.g === "studio" && !/marke|profil/i.test(f.title)) R.nichtErlaubt.push({ t: f.title, d: "Veröffentlichen nur durch dich. Entwürfe lege ich selbst an, sobald ein bestätigter Anlass vorliegt (z. B. Meetup mit Datum und Ort)." });
    else if (aussen) R.nichtErlaubt.push({ t: f.title, d: "Außenwirkung – nur durch dich. " + (P && P.vorhanden ? "Aufgabe vorhanden: „" + P.vorhanden.title + "“." : "Lösungsweg steht unter „Empfehlungen“.") });
    else if (f.g === "task") R.nichtErlaubt.push({ t: f.title, d: "Die Aufgaben selbst erledigst du; Fristen und Reihenfolge habe ich geprüft." });
    else R.nichtErlaubt.push({ t: f.title, d: "Entscheidung bei dir: " + (P && P.optionen && P.optionen.length ? P.optionen.join(" / ") : f.action) });
    });
  // ab 2.44: Kategorie-Freigaben – vorbereitete Lösungen genau der Kategorien übernehmen, die der Gründer eingeschaltet hat
  // (je Hinweis nur die passende Kategorie; ein Rückgängig-Punkt; Ergebnis am Datenstand geprüft; nie bei Not-Aus)
  if (tun && typeof katFuer === "function") {
    const K = R.vorbereitet.filter((x) => katFuer(x.fid) && activeGrant(katFuer(x.fid), T));
    if (K.length && (await makeUndoPoint("Vor Übernahme mit Kategorie-Freigabe (Management-Lauf)"))) {
      for (const x of K) {
        const kat = katFuer(x.fid);
        // ab 2.46: Freigabe und Not-Aus vor JEDER Aktion neu prüfen (Widerruf oder Not-Aus während des Laufs greifen sofort)
        if (laufNotaus()) {
          R.notaus = true;
          R.blockiert.push({ t: x.t, d: "Not-Aus während des Laufs eingeschaltet – nicht ausgeführt", kat });
          continue;
        }
        if (!activeGrant(kat, T)) {
          R.blockiert.push({ t: x.t, d: "Kategorie-Freigabe während des Laufs widerrufen – nicht ausgeführt", kat });
          continue;
        }
        let r = null;
        try {
          FIND_MEMO = null;
          const f = findings().find((y) => y.id === x.fid);
          const vb = f && lsgVorbereitet(f, T);
          const fn = vb && ("applyKat" in vb ? vb.applyKat : vb.apply);
          if (!fn) {
            R.vorbereitet = R.vorbereitet.filter((y) => y !== x);
            R.unnoetig.push({ t: x.t, d: "nichts mehr zu ändern – bereits erledigt" });
            continue;
          }
          r = await act(kat, "auto", () => {
            const n = fn(T);
            // ab 2.46: 0 Änderungen ist kein Fehlschlag (wurde im Protokoll als „fehlgeschlagen“ gezählt) – nur „nichts zu tun“
            return { ok: true, n, detail: GRANTABLE[kat].n + ": " + str(x.t, 60) + " (" + n + " geändert)" };
          });
        } catch (e) {
          // ab 2.46: Ausnahme in einer einzelnen Aktion – die übrigen laufen weiter; Teiländerungen sichert der Rückgängig-Punkt
          const d = fehlerText(e);
          R.fehler.push({ t: x.t, d, kat });
          if (typeof logEvent === "function") logEvent("error", "lauf.fehler", "Kategorie " + kat + ": " + d);
          continue;
        }
        if (r && r.ok && !(r.n > 0)) r = { ok: false }; // nichts geändert → unten als „bereits erledigt“ einordnen
        if (!r || !r.ok) {
          // ab 2.45: Grund sichtbar machen – Freigabe/Kontingent fehlt (blockiert) oder technisch fehlgeschlagen
          // ab 2.46: ok:false ohne Fehlertext heißt „0 geändert“ (bereits erledigt) – nie als Fehler mit leerem Text
          if (r && r.refused) (x.d += " – Kategorie-Freigabe greift nicht: " + r.error), R.blockiert.push({ t: x.t, d: r.error || "von der Richtlinie abgelehnt", kat });
          else if (r && r.ok === false && r.error) R.fehler.push({ t: x.t, d: fehlerText(r.error), kat });
          else R.vorbereitet = R.vorbereitet.filter((y) => y !== x), R.unnoetig.push({ t: x.t, d: "nichts mehr zu ändern – bereits erledigt" });
          continue;
        }
        FIND_MEMO = null;
        const weg = !findingsCalc().some((y) => y.id === x.fid);
        if (typeof lernNotiz === "function") lernNotiz(x.fid, weg ? 2 : 1);
        R.vorbereitet = R.vorbereitet.filter((y) => y !== x);
        // ab 2.46: Fristen neu ordnen ist keine Erledigung – die Aufgaben selbst bleiben offen (§13)
        R.erledigt.push({ t: x.t + (kat === "kat.fristen" ? " – neu geordnet (Aufgaben bleiben offen, nicht erledigt)" : " – selbst übernommen"), neuGeplant: kat === "kat.fristen", d: "Kategorie-Freigabe „" + GRANTABLE[kat].n + "“: " + x.d, kat, pruef: () => (weg ? "geprüft: Hinweis danach erledigt" : "teilweise: Hinweis besteht weiter"), rueck: "über „Mehr › Daten › Rückgängig“" });
      }
    }
  }
  // ab 2.67: Arbeitspakete ohne Außenwirkung vollständig selbst bearbeiten (nur mit aktiver Kategorie-Freigabe „kat.pakete“)
  if (tun && typeof paketeAuto === "function" && activeGrant("kat.pakete", T)) {
    await schritt("Arbeitspakete selbst bearbeiten", async () => {
      const A = await paketeAuto(T, { abbruch: laufNotaus });
      for (const x of A.fertig) R.erledigt.push({ t: x.t + " – Arbeitspaket selbst bearbeitet", d: x.d, kat: "kat.pakete", pruef: () => (x.gut ? "geprüft: alles gespeichert" + (x.stufe && typeof AP_STUFE_NAME !== "undefined" ? ", Stufe „" + AP_STUFE_NAME[x.stufe] + "“" : "") + (x.pruefAm ? ", Wirkung wird am " + fmt(x.pruefAm) + " geprüft" : "") : "teilweise: nicht alles gespeichert") });
      for (const x of A.wartet) R.wartet.push({ t: x.t, d: x.d });
      for (const x of A.blockiert) R.blockiert.push({ t: x.t, d: x.d, kat: "kat.pakete" });
    });
  }
  // Agent-Eingang: Belege und Webseite (nur Anzahl – Inhalte bleiben im Eingang)
  if (typeof belegOffen === "function" && belegOffen(T).length) {
    const O = belegOffen(T),
      H = O.map((e) => belegHinweise(e, T));
    const z = (k) => H.filter((h) => h.some((x) => x.k === k)).length;
    const teile = [z("dup") && z("dup") + " möglicherweise doppelt", z("zahlung") && z("zahlung") + " Zahlungsbestätigung(en) ohne zweite Ausgabe", z("bezug") && z("bezug") + " Mahnung(en) mit zugehöriger Rechnung", z("wdh") && z("wdh") + " vermutlich laufende Kosten", z("frist") && z("frist") + " Frist = Eingangsdatum"].filter(Boolean);
    R.wartet.push({ t: pl(O.length, "Finanz-Entwurf", "Finanz-Entwürfe"), d: "Betrag, Datum und Zahlungsstatus stehen nur im Beleg (unbekannt ≠ 0 €)." + (teile.length ? " Markiert: " + teile.join(", ") + "." : "") });
  }
  // Strategisch fehlende Angaben (Phase, Ziel) als „wartet“, aber nur einmal
  if (ph.id === "unbekannt" && !R.wartet.some((x) => /Kunden-App/.test(x.t))) R.wartet.push({ t: "Stand der Kunden-App", d: "Ist sie veröffentlicht? Davon hängt die Einordnung von Registrierungen und Marketing ab." });
  // ab 2.40: Lösungen für die wichtigsten Schwerpunkte entwickeln (Vorarbeit statt nur „es fehlt“)
  // nur für den Bericht im Chat nötig – der stille Lauf beim Öffnen (by: "auto") spart sich die Berechnung
  if (typeof kxSchwerpunkte === "function" && opt.by !== "auto") {
    for (const h of kxSchwerpunkte(T, 5).liste) {
      const v = h.vorarbeit.filter((x) => !/^vorbereitete Lösung/.test(x));
      if (v.length) R.entwickelt.push({ t: h.titel, d: v.join("; ") + "." });
    }
    if (typeof spOrtFehlt === "function" && spOrtFehlt(T) && T.meetup && T.meetup.date) R.recherche = typeof rechercheOderWissen === "function" ? rechercheOderWissen("ort", T, now) : [{ k: "vorlage", t: spRecherche("ort", T) }];
  }
  // Wirkung nur aus ausgewerteten Maßnahmen (deine Auswertung „wirksam“) – nie aus einer Ausführung allein
  for (const x of liveTasks(T).filter((x) => x.measure && x.measure.outcome === "wirksam" && x.measure.checkAt && x.measure.checkAt >= addDays(t, -60)).slice(0, 4)) R.wirksam.push({ t: x.title, d: "von dir als wirksam ausgewertet (" + fmt(x.measure.checkAt) + ")" });
  // Technische Grenzen, die diesen Lauf betreffen
  if (F1.some((f) => /^(m-nv|m-st-ig|ig-rate)/.test(f.id) || /follower|reichweite/i.test(f.title))) R.technisch.push({ t: "Instagram-Werte automatisch abrufen", d: "keine Verbindung zu Instagram – Werte bitte unter Kennzahlen eintragen" });
  R.technisch.push({ t: "Was ohne geöffnetes Gerät läuft", d: "Der Hintergrund-Agent arbeitet auch bei ausgeschalteten Geräten: Überwachung, Lagebild, Aufträge, Recherchen über Claude und Entscheidungsvorlagen aus der freigegebenen Zusammenfassung (nur Kategorien und Zahlen). Was deine verschlüsselten Einträge selbst ändert (Aufgaben, Entwürfe, Gedächtnis), läuft beim Öffnen der App – der Schlüssel liegt nur auf deinen Geräten." });
  if (R.notaus) R.nichtErlaubt.unshift({ t: "Ausführung", d: "Not-Aus ist eingeschaltet – ich habe nur analysiert und vorbereitet, nichts ausgeführt." });
  if (R.wiederholt) R.unnoetig.unshift({ t: "Erneute Ausführung", d: "Seit dem letzten Lauf um " + new Date(R.letzter.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " hat sich nichts geändert – nichts doppelt ausgeführt." });
  // 7. Ergebnis am Datenstand prüfen (nicht an einer Behauptung)
  for (const e of R.erledigt) e.ergebnis = e.pruef ? e.pruef() : "";
  const weg = F0.filter((f) => !F1.some((g) => g.id === f.id));
  if (weg.length) R.pruefung.push("Danach erledigte Hinweise: " + weg.map((f) => "„" + f.title + "“").join(", ") + ".");
  const neu = F1.filter((f) => !ids0.has(f.id));
  if (neu.length) R.pruefung.push("Neu aufgetreten: " + neu.map((f) => "„" + f.title + "“").join(", ") + ".");
  R.undo = undo;
  R.stand = laufStand(T);
  R.art = laufArt(R);
  const kurz = { erledigt: R.erledigt.length, vorbereitet: R.vorbereitet.length, wartet: R.wartet.length, fehler: R.fehler.length, blockiert: R.blockiert.length, kat: R.erledigt.filter((x) => x.kat).length };
  LAUF_ZULETZT = R;
  if (!R.wiederholt) {
    logAction("lauf.run", opt.by || "chat", !R.fehler.length, LAUF_ART[R.art] + ": erledigt " + kurz.erledigt + ", vorbereitet " + kurz.vorbereitet + ", wartet " + kurz.wartet + (R.fehler.length ? ", Fehler: " + R.fehler.map((x) => x.t + " – " + x.d).join("; ").slice(0, 200) : "") + (R.notaus ? " (Not-Aus)" : ""));
    await kvPut("lauf-last", { at: now, stand: R.stand, by: R.by, art: R.art, ...kurz });
  }
  return R;
}
/* ab 2.45: Ergebnis des letzten Laufs dieser Sitzung (z. B. der gezielten Prüfung nach dem Einschalten einer Kategorie) */
let LAUF_ZULETZT = null;
/* ab 2.45: Ergebnisart eines Laufs – ein übersprungener Lauf erscheint nie als ausgeführter Lauf
   ab 2.46: die acht Ergebnisarten nach Vorgabe des Gründers. „Teilweise“ nur, wenn neben erledigter Arbeit etwas fehlschlug oder
   blockiert wurde – offene Vorbereitungen für deine Freigabe machen einen erfolgreichen Lauf nicht zu einem teilweisen. */
const LAUF_ART = {
  erfolg: "Erfolgreich ausgeführt",
  teilweise: "Teilweise erfolgreich",
  nichts: "Keine Arbeit erforderlich",
  info: "Wartet auf Angaben",
  freigabe: "Wartet auf Freigabe",
  sicherheit: "Durch Sicherheitsregel blockiert",
  fehler: "Technisch fehlgeschlagen",
  zeitsperre: "Wegen Zeitbegrenzung übersprungen",
  // ältere gespeicherte Ergebnisse (bis 2.45) weiter lesbar
  vollstaendig: "Erfolgreich ausgeführt",
  notaus: "Durch Sicherheitsregel blockiert (Not-Aus)",
};
function laufArt(R) {
  if (R.wiederholt) return "zeitsperre";
  const n = R.erledigt.length,
    f = R.fehler.length,
    b = R.blockiert.length;
  if (R.notaus && !n) return "sicherheit";
  if (f && !n) return "fehler";
  if (n && (f || b)) return "teilweise";
  if (n) return "erfolg";
  if (b) return "sicherheit";
  if (R.vorbereitet.length) return "freigabe";
  if (R.wartet.length) return "info";
  return "nichts";
}
/* ab 2.46: Fehlertext ist nie leer (Ursache des Praxisfehlers „Technisch fehlgeschlagen:“ am 15.12.) */
function fehlerText(e) {
  if (e == null || e === "") return "unbekannter Fehler (keine Fehlermeldung übergeben)";
  if (Array.isArray(e)) return e.length ? e.map((x) => fehlerText(x && (x.d || x.message || x))).join("; ") : "unbekannter Fehler (leere Fehlerliste)";
  const m = typeof e === "string" ? e : e.message || e.d || e.name || "";
  const t = String(m).trim();
  return t ? str(t, 200) : "unbekannter Fehler ohne Meldung (" + ((e && e.constructor && e.constructor.name) || typeof e) + ")";
}
/* Not-Aus des Hintergrund-Agenten (in der App zuletzt bekannter Stand) */
const laufNotaus = () => !!(typeof AGENT !== "undefined" && AGENT && AGENT.status && AGENT.status.einstellungen && AGENT.status.einstellungen.notaus);
/* ab 2.46: eine Zeile für „Mehr › Autonomie“ – aus dem Ergebnis oder aus einer Ausnahme (nie leer) */
function laufZeile(L) {
  if (!L) return LAUF_ART.fehler + ": " + fehlerText(null);
  if (L.ausnahme) return LAUF_ART.fehler + ": " + fehlerText(L.ausnahme) + " – wird beim nächsten Öffnen erneut versucht; bereits Erledigtes nicht doppelt";
  const kat = L.erledigt.filter((x) => x.kat).length;
  return [
    LAUF_ART[L.art || laufArt(L)],
    L.erledigt.length + " erledigt" + (kat ? " (davon " + kat + " mit Kategorie-Freigabe)" : ""),
    L.vorbereitet.length + " freigabebereit",
    L.wartet.length + " warten auf Angaben",
    L.blockiert.length ? L.blockiert.length + " blockiert (" + str(L.blockiert[0].d, 80) + ")" : "",
    L.fehler.length ? L.fehler.length + " fehlgeschlagen: " + L.fehler.map((x) => x.t + " – " + x.d).join("; ").slice(0, 200) : "",
    L.notaus ? "Not-Aus: nichts ausgeführt" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
/* Bericht als Chat-Blöcke (kurz, gegliedert, ohne Wiederholung bekannter Listen) */
function laufBloecke(R) {
  const B = [];
  const n = R.erledigt.length;
  B.push({ k: "h", t: "Management-Lauf " + new Date(R.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " – " + LAUF_ART[R.art || laufArt(R)] });
  B.push({ k: "fakt", t: (R.notaus ? "Not-Aus aktiv: nur analysiert. " : "") + pl(n, "Arbeit", "Arbeiten") + " ausgeführt und geprüft, " + (R.angefordert.length ? R.angefordert.length + " angefordert (Ergebnis steht aus), " : "") + pl(R.entwickelt.length, "Lösung", "Lösungen") + " entwickelt, " + pl(R.vorbereitet.length, "Lösung", "Lösungen") + " freigabebereit, " + R.wartet.length + " " + (R.wartet.length === 1 ? "Punkt wartet" : "Punkte warten") + " auf Angaben von dir." });
  // ab 2.43: Ergebnisse und Entscheidungen zuerst; Grenzen, Technisches und Unnötiges als aufklappbare Einzelheiten
  const DETAIL = new Set(["nichtErlaubt", "technisch", "unnoetig"]);
  const grp = (k, L, f) => {
    if (!L.length) return;
    const d = DETAIL.has(k) ? { d: 1 } : {};
    B.push({ k: "h", t: LAUF_GRUPPEN[k], ...d });
    for (const x of L.slice(0, 8)) B.push({ k: "fakt", t: f(x), ...d });
    if (L.length > 8) B.push({ k: "hinweis", t: "… und " + (L.length - 8) + " weitere.", ...d });
  };
  grp("erledigt", R.erledigt, (x) => x.t + (x.d ? ": " + x.d : "") + (x.ergebnis ? " (" + x.ergebnis + ")" : ""));
  grp("angefordert", R.angefordert, (x) => x.t + " – " + x.d);
  grp("entwickelt", R.entwickelt, (x) => x.t + " – " + x.d);
  if (R.recherche) B.push(...R.recherche); // ab 2.43: vorhandene Claude-Recherche statt Kopierauftrag
  grp("vorbereitet", R.vorbereitet, (x) => x.t + " – " + x.d);
  grp("wartet", R.wartet, (x) => x.t + " – " + x.d);
  grp("nichtErlaubt", R.nichtErlaubt, (x) => x.t + " – " + x.d);
  grp("technisch", R.technisch, (x) => x.t + " – " + x.d);
  grp("unnoetig", R.unnoetig, (x) => x.t + " – " + x.d);
  if (R.pruefung.length) B.push({ k: "h", t: "Ergebnisprüfung", d: 1 }, ...R.pruefung.map((t) => ({ k: "fakt", t, d: 1 })));
  grp("wirksam", R.wirksam, (x) => x.t + " – " + x.d);
  if (!R.wirksam.length) B.push({ k: "hinweis", t: "Wirkung nachgewiesen: noch keine – Ausführen und Prüfen belegt keine Wirkung; dafür braucht es deine Auswertung einer Maßnahme." });
  if (R.vorbereitet.length) B.push({ k: "hinweis", t: "Mit „Alle übernehmen“ unten übernimmst du die vorbereiteten Lösungen mit einem Tipp (Rückgängig-Punkt wird vorher angelegt)." });
  // ab 2.44: welche Kategorie-Freigabe diese Arbeit künftig selbst erledigen würde (nur Hinweis – eingeschaltet wird nur durch dich)
  const kOff = typeof katFuer === "function" ? [...new Set(R.vorbereitet.map((x) => katFuer(x.fid)).filter((k) => k && !activeGrant(k)))] : [];
  if (kOff.length) B.push({ k: "hinweis", t: "Selbst übernehmen könnte ich davon künftig mit einer Kategorie-Freigabe: " + kOff.map((k) => "„" + GRANTABLE[k].n + "“").join(", ") + " (Mehr › Autonomie; aus, bis du sie einschaltest).", d: 1 });
  return B;
}
/* Chat-Aktionen zum Lauf: erledigte Arbeiten (mit gezieltem Rückgängig) und EIN Sammel-Tipp für alle Vorbereitungen */
function laufAktionen(R) {
  const A = [];
  const u = R.undo || {};
  if (u.posts.length || u.flags.length || u.links.length) A.push({ type: "lauf.undo", args: { posts: u.posts, flags: u.flags, links: u.links }, status: "erledigt", title: "Arbeiten dieses Laufs (" + R.erledigt.filter((e) => !/Datenfehler|Webseite/.test(e.t)).length + ")", undo: { posts: u.posts, flags: u.flags, links: u.links } });
  if (R.vorbereitet.length) A.push({ type: "lauf.batch", args: { fids: R.vorbereitet.map((x) => x.fid), titel: R.vorbereitet.map((x) => x.t) }, status: "offen", title: "Alle " + R.vorbereitet.length + " vorbereiteten Lösungen übernehmen" });
  return A;
}
/* Sammel-Übernahme vorbereiteter Lösungen (nur durch den Gründer; ein Rückgängig-Punkt für alle) */
async function laufUebernehmen(fids) {
  if (!(await makeUndoPoint("Vor Übernahme aus dem Management-Lauf"))) return { ok: false, error: "Rückgängig-Punkt nicht möglich – nichts verändert" };
  let n = 0,
    weg = 0;
  const done = [];
  for (const fid of fids || []) {
    FIND_MEMO = null;
    const f = findings().find((x) => x.id === fid);
    const vb = f && lsgVorbereitet(f);
    if (!vb || !vb.apply) continue;
    const k = vb.apply(S);
    n += k;
    FIND_MEMO = null;
    const ok = !findingsCalc().some((x) => x.id === fid);
    if (ok) weg++;
    lernNotiz(fid, ok ? 2 : 1);
    done.push(f.title);
  }
  if (typeof LSG_LAST !== "undefined") LSG_LAST = { at: Date.now(), text: pl(done.length, "Lösung", "Lösungen") + " übernommen" };
  return { ok: done.length > 0, error: done.length ? "" : "Nichts mehr zu übernehmen – die Hinweise haben sich erledigt.", detail: weg + " von " + done.length + " Hinweisen danach erledigt (" + n + " Änderungen)", n, weg };
}
/* Gezieltes Rückgängig der Lauf-Arbeiten (Markierungen, Verknüpfungen, Entwürfe) */
function laufUndo(u) {
  let n = 0;
  for (const id of u.flags || []) {
    const p = S.studio && S.studio.posts.find((y) => y.id === id);
    if (p && p.pruefen) delete p.pruefen, touch(p), n++;
  }
  for (const id of u.links || []) {
    const x = S.tasks.find((y) => y.id === id);
    if (x && x.fid) delete x.fid, touch(x), n++;
  }
  for (const id of u.posts || []) {
    const p = S.studio && S.studio.posts.find((y) => y.id === id);
    if (p && !p.deleted) (p.deleted = true), touch(p), n++;
  }
  return n;
}
/* Beim Öffnen der App: Lauf ohne Chat, höchstens alle 6 Stunden – kein Bericht, nur Protokoll.
   ab 2.45: Ursache des Praxisfehlers (15.12.): „Jetzt durchlaufen“ nach dem Einschalten von Kategorie-Freigaben wurde ebenfalls
   von der 6-Stunden-Sperre des automatischen Starts blockiert. Jetzt gilt die Sperre nur für den automatischen Start.
   Ein manueller Lauf und eine geänderte Freigabelage laufen sofort; Doppelausführung verhindern weiterhin die Warteschlange
   (managementLauf) und der Datenstand-Schutz (gleicher Stand inkl. Freigaben innerhalb von 10 Minuten → nichts doppelt). */
const LAUF_SPERRE = 6 * 3600e3;
async function laufBeimStart(reason = "start") {
  const last = (await kvGet("lauf-last").catch(() => null)) || null;
  const manuell = reason === "manuell" || reason === "freigabe";
  const neueFreigabe = !!last && laufFreigabeStand(S) !== laufFreigabeAus(last.stand);
  if (!manuell && !neueFreigabe && last && !(last.fehler > 0) && Date.now() - last.at < LAUF_SPERRE) return { gesperrt: true, last, bis: last.at + LAUF_SPERRE };
  return managementLauf({ by: manuell ? reason : neueFreigabe ? "freigabe" : "auto" });
}
const laufFreigabeAus = (stand) => String(stand || "").split(":").slice(8).join(":");
/* ab 2.45: gezielte Prüfung direkt nach dem Einschalten einer Kategorie (nur Stufe 0/1 und die eingeschalteten Kategorien) */
async function laufNachFreigabe() {
  return managementLauf({ by: "freigabe" });
}
