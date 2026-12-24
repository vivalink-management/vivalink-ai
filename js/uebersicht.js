/* ab 2.46: Einordnung und Überblick – rein berechnet aus vorhandenen Daten, nie gespeichert, nie an eine KI oder den Server.
   §13 Aufgaben-Einordnung (was die AI selbst kann, was sie vorbereitet, was nur der Gründer tun kann)
   §21 Belege bündeln (Rechnung/Zahlung als Paar, fehlende Angaben in EINER Rückfrage)
   §25 Arten der „Entscheidungen für dich“ (strategisch, unvermeidbare Freigabe, Information nur von dir)
   §26 kompakter Diagnosebericht ohne private Inhalte
   §27 persönliche Übersicht (erledigt, in Bearbeitung, vorbereitet, Entscheidung nötig, technische Einschränkung)
   §32–§34 Kennzahlen in 10 getrennten Kategorien (ohne Doppelzählung) und Abhängigkeit von Claude Code.
   Grundsatz: Zahlen, die die App nicht kennt, heißen „unbekannt“ bzw. „nicht messbar“ – nie 0 und nie geschätzt. */

/* ---------- §13 Aufgaben-Einordnung ---------- */
const AUFG_ART = {
  selbst: "kann die AI selbst ordnen oder erledigen (mit Kategorie-Freigabe)",
  entwurf: "die AI bereitet einen Entwurf vor – du gibst frei",
  wissen: "aus deinem bestätigten Gedächtnis beantwortbar",
  recherche: "Recherche über Claude (geplante Aufgabe) möglich",
  abhaengig: "wartet auf eine andere Aufgabe",
  nurdu: "nur durch dich",
};
const AUFG_AUSSEN = /\b(bezahl\w*|überweis\w*|unterschreib\w*|unterzeichn\w*|anruf\w*|telefonier\w*|vor ort|besichtig\w*|kaufen|bestell\w*|buchen|reservier\w*|kündig\w*|vertrag\w*|treffen mit|gespräch mit|termin mit|veröffentlich\w*|posten)\b/i;
const AUFG_RECHERCHE = /\b(recherch\w*|vergleich\w*|herausfinden|finden|suche\w*|anbieter\w*|preise|location\w*|ort für|orte für|lokal\w* für|marktanalyse|wettbewerb\w*)\b/i;
const AUFG_ENTWURF = /\b(beitrag|beiträge|post|instagram|caption|text\w*|entwurf\w*|e-?mail\w*|antwort\w*|schreib\w*|ankündig\w*|flyer|newsletter|formulier\w*|einladung\w*)\b/i;
const AUFG_ORDNEN = /\b(ordn\w*|sortier\w*|aufräum\w*|priorisier\w*|zusammenfass\w*|übersicht|frist\w* prüfen|dubletten?)\b/i;
const aufgWorte = (s) => new Set((String(s || "").toLowerCase().match(/[a-zäöüß]{5,}/g) || []).filter((w) => !/^(nicht|einen|einer|eines|diese|dieser|meine|deine|unsere|bitte|heute|morgen|woche|vivalink)$/.test(w)));
function aufgabeEinordnen(x, T = S) {
  const t = String((x && x.title) || "") + " " + String((x && x.area) || "");
  const b = typeof blockedBy === "function" ? blockedBy(x, T) : null;
  if (b) return { art: "abhaengig", grund: "wartet auf „" + str(b.title || "", 40) + "“", geschuetzt: false };
  const verbindlich = typeof LSG_VERBINDLICH !== "undefined" && LSG_VERBINDLICH.test(t);
  if (x.decision) return { art: "nurdu", grund: "geschäftliche Entscheidung", geschuetzt: verbindlich };
  if (verbindlich) return { art: "nurdu", grund: "verbindliche oder externe Frist – wird nie automatisch verschoben oder erledigt", geschuetzt: true };
  if (AUFG_AUSSEN.test(t)) return { art: "nurdu", grund: "Handlung mit Außenwirkung (Zahlung, Vertrag, Kontakt, Veröffentlichung) – nie automatisch", geschuetzt: false };
  if (AUFG_RECHERCHE.test(t)) return { art: "recherche", grund: "Claude kann recherchieren; das Ergebnis ist eine Vorlage, keine Entscheidung", geschuetzt: false };
  if (AUFG_ENTWURF.test(t)) return { art: "entwurf", grund: "Entwurf möglich; Versand bzw. Veröffentlichung bleibt bei dir", geschuetzt: false };
  const W = aufgWorte(x.title);
  if (W.size) {
    const m = (T.memory || []).find((y) => y.active && y.status === "confirmed" && !y.private && [...aufgWorte(y.title + " " + y.text)].filter((w) => W.has(w)).length >= 2);
    if (m) return { art: "wissen", grund: "passender bestätigter Eintrag „" + str(m.title, 40) + "“", geschuetzt: false, bezug: m.id };
  }
  if (AUFG_ORDNEN.test(t)) return { art: "selbst", grund: "Ordnen und Zusammenfassen ohne Außenwirkung", geschuetzt: false };
  return { art: "nurdu", grund: "keine sichere Einordnung – bleibt bei dir", geschuetzt: false };
}
function aufgabenEinordnung(T = S) {
  const L = (T.tasks || []).filter((x) => !x.done && !x.deleted);
  const Z = Object.fromEntries(Object.keys(AUFG_ART).map((k) => [k, []]));
  for (const x of L) Z[aufgabeEinordnen(x, T).art].push(x.id);
  return { gesamt: L.length, Z, geschuetzt: L.filter((x) => aufgabeEinordnen(x, T).geschuetzt).length };
}

/* ---------- §25 Arten der Entscheidungen ---------- */
const ENTSCH_ART = {
  strategisch: "Strategisch",
  freigabe: "Freigabe",
  info: "Nur du weißt es",
  // technische und interne Punkte erscheinen bewusst NICHT unter „Entscheidungen für dich“ – die AI erledigt sie selbst
  technisch: "Technisch (erledigt die AI)",
  intern: "Intern (erledigt die AI)",
};
function entscheidungArt(d) {
  const t = String((d && d.title) || "");
  if (/^Berechtigung:/.test(t) || (d && d.a === "stOpenNext")) return "freigabe";
  if (/^Rückfrage:/.test(t)) return "info";
  return "strategisch";
}
const ENTSCH_REIHE = ["strategisch", "freigabe", "info"];

/* ---------- §21 Belege bündeln ---------- */
function belegBuendel(T = S) {
  if (typeof belegOffen !== "function") return { paare: [], einzeln: 0, fehlt: {}, frage: "" };
  const O = belegOffen(T);
  const paare = [],
    inPaar = new Set();
  for (const e of O) {
    const z = belegZuordnung(e, T);
    if ((z.k === "bestaetigt" || z.k === "moeglich" || z.k === "zusammen") && z.bezug && !inPaar.has(e.id) && !inPaar.has(z.bezug.id)) {
      const rechnung = z.art === "rechnung" ? e : z.bezug,
        zahlung = z.art === "rechnung" ? z.bezug : e;
      paare.push({ rechnung: rechnung.id, zahlung: zahlung.id, sicher: z.k !== "moeglich" });
      inPaar.add(e.id), inPaar.add(z.bezug.id);
    }
  }
  // fehlende Angaben je Vorgang (ein Paar = ein Vorgang; die Zahlungsbestätigung ist keine zweite Ausgabe)
  const fehlt = {};
  const vorgaenge = O.filter((e) => !paare.some((p) => p.zahlung === e.id));
  for (const e of vorgaenge) for (const f of belegFehlt(e)) fehlt[f] = (fehlt[f] || 0) + 1;
  const teile = Object.entries(fehlt).map(([f, n]) => f + " (" + n + "×)");
  const frage = vorgaenge.length && teile.length ? "Für " + pl(vorgaenge.length, "offenen Vorgang", "offene Vorgänge") + " fehlen: " + teile.join(", ") + ". Am schnellsten: Belege einmal durchsehen und die Angaben aus den E-Mails eintragen – unbekannte Werte bleiben unbekannt." : "";
  return { paare, vorgaenge: vorgaenge.length, offen: O.length, fehlt, frage };
}
function belegBuendelHtml(T = S) {
  const B = belegBuendel(T);
  if (!B.offen) return "";
  return `<div class="card" id="belegBuendel"><b>${esc(pl(B.offen, "offener Entwurf", "offene Entwürfe"))} = ${esc(pl(B.vorgaenge, "Vorgang", "Vorgänge"))}</b>${B.paare.length ? `<div class="mut">${esc(pl(B.paare.length, "Paar", "Paare"))} aus Rechnung und Zahlungsbestätigung erkannt (${esc(String(B.paare.filter((p) => p.sicher).length))} eindeutig über die Nummer) – zählt je einmal, keine zweite Ausgabe.</div>` : ""}${B.frage ? `<div class="mut" id="belegFrage">${esc(B.frage)}</div>` : ""}</div>`;
}

/* ---------- §32–§34 Kennzahlen in 10 Kategorien ---------- */
const KZ10 = [
  ["routine", "Technische Routine"],
  ["tests", "Technische Tests"],
  ["behoben", "Behobene Fehler"],
  ["intern", "Interne Organisation"],
  ["geschaeft", "Selbst ausgeführte Geschäftsarbeit"],
  ["vorbereitet", "Vorbereitet (wartet auf dich)"],
  ["delegiert", "An Claude delegiert"],
  ["claudeFertig", "Durch Claude abgeschlossen"],
  ["wirksam", "Nachweislich wirksam"],
  ["eingriffe", "Persönliche Eingriffe"],
];
/* Jede Handlung zählt genau einmal: lokale Handlungen aus dem Protokoll dieses Geräts (7 Tage), Agent-Zahlen aus dessen
   eigener Auswertung (7 Tage). Die Quellen überschneiden sich nicht: der Agent zählt seine Aufträge, die App ihre Aktionen. */
function kennzahlen10(au, now = Date.now()) {
  const E = typeof entlastung === "function" ? entlastung(au, 7, now) : { Z: {} };
  const Z = E.Z || {};
  const seit = now - 7 * 864e5;
  const A = (typeof ACTIONS !== "undefined" && Array.isArray(ACTIONS) ? ACTIONS : []).filter((x) => x.at >= seit);
  const inc = typeof incidentZahlen === "function" ? incidentZahlen() : null;
  const t = au && au.tage7;
  const lokalEingriffe = A.filter((x) => x.by === "gruender" && x.ok).length;
  const v = {
    routine: Z.routine || 0,
    tests: t ? Z.test || 0 : null,
    behoben: inc ? inc.behoben : null,
    intern: Z.intern || 0,
    geschaeft: Z.geschaeft || 0,
    vorbereitet: (Z.entwurf || 0) + (Z.entscheidung || 0),
    delegiert: t ? Z.delegiert || 0 : null,
    claudeFertig: t ? Z.recherche || 0 : null,
    wirksam: t ? Z.wirkung || 0 : null,
    eingriffe: lokalEingriffe + (t && Number.isFinite(t.manuell) ? t.manuell : 0),
  };
  return { v, agent: !!t };
}
/* §34 Abhängigkeit von Claude Code: was die AI ohne Claude löst, was über die geplante Claude-Aufgabe läuft, und was
   (nicht messbar) der Gründer selbst in Claude Code anstoßen musste. */
function claudeAbhaengigkeit() {
  const inc = typeof incidentZahlen === "function" ? incidentZahlen() : null;
  if (!inc) return { intern: null, claude: null, anteil: null, persoenlich: "nicht messbar" };
  const claude = inc.behoben - inc.internBehoben;
  const summe = inc.behoben;
  return {
    intern: inc.internBehoben,
    claude,
    offen: inc.offen,
    anteil: summe ? Math.round((inc.internBehoben / summe) * 100) : null,
    // die App sieht nicht, ob der Gründer Claude Code selbst geöffnet hat – daher ausdrücklich nicht gezählt
    persoenlich: "nicht messbar",
  };
}
function kennzahlen10Html(au) {
  const K = kennzahlen10(au);
  const C = claudeAbhaengigkeit();
  const z = (k, n) => `<div class="kv" data-kz="${k}"><span class="lbl">${esc(n)}</span><b class="zahl">${K.v[k] == null ? "unbekannt" : esc(String(K.v[k]))}</b></div>`;
  return `<details class="card agd" id="kz10"><summary><b>10 Kennzahlen (7 Tage)</b></summary>${KZ10.map(([k, n]) => z(k, n)).join("")}
<div class="mut" style="font-size:13px">Jede Handlung zählt nur in einer Kategorie. Lokale Zahlen stammen aus dem Protokoll dieses Geräts, die übrigen aus der Auswertung des Hintergrund-Agenten${K.agent ? "" : " (noch nicht geladen – daher „unbekannt“)"}. Routine und Tests sind kein Geschäftserfolg.</div>
<div class="kv" id="kzClaude"><span class="lbl">Fehler ohne Claude behoben / über Claude</span><b class="zahl">${C.intern == null ? "unbekannt" : esc(C.intern + " / " + C.claude)}</b></div>
<div class="mut" style="font-size:13px" id="kzClaudeText">${C.anteil == null ? "Noch kein behobener Fehler – Anteil nicht berechenbar." : esc("Anteil ohne Claude: " + C.anteil + " %.")} Wie oft du Claude Code selbst öffnen musstest: ${esc(C.persoenlich)} (die App sieht das nicht).</div></details>`;
}

/* ---------- §26 Diagnosebericht (ohne private Inhalte) ---------- */
async function diagnoseBericht(au, now = Date.now()) {
  const L = [];
  L.push("Vivalink Management AI " + APP_VERSION + " · Datenformat " + SCHEMA + " · " + new Date(now).toISOString().slice(0, 16).replace("T", " ") + " UTC");
  const last = await kvGet("lauf-last").catch(() => null);
  L.push("Letzter Management-Lauf: " + (last && last.at ? new Date(last.at).toISOString().slice(0, 16).replace("T", " ") + " UTC · " + ((typeof LAUF_ART !== "undefined" && LAUF_ART[last.art]) || last.art || "unbekannt") + (last.fehler ? " · " + last.fehler + " Schritt(e) mit Fehler" : "") : "noch keiner"));
  const inc = typeof incidentZahlen === "function" ? incidentZahlen() : null;
  if (inc) L.push("Störungen: " + inc.offen + " offen, " + inc.behoben + " behoben (" + inc.internBehoben + " ohne Claude), " + inc.auftraege + " Reparaturaufträge, " + inc.unvollstaendig + " Rückmeldungen unvollständig, " + inc.wiederkehrend + " wiederkehrend" + (inc.reparaturen != null ? ", " + inc.reparaturen + " Reparaturverfahren (" + inc.reparaturenWirksam + " wirksam), " + inc.kiAnalysen + " KI-Analysen" : "") + (typeof CLAUDE_AUS_CACHE !== "undefined" ? " · Claude-Anbindung " + (CLAUDE_AUS_CACHE ? "abgeschaltet" : "an") : ""));
  if (typeof INC !== "undefined" && INC && INC.items)
    for (const it of Object.values(INC.items).filter((x) => !x.resolvedAt).slice(0, 5)) L.push("  · " + it.key + " – " + (typeof incidentStufe === "function" ? incidentStufe(it).t : "offen") + " (seit Version " + (it.version || "?") + ")");
  const seit = now - 7 * 864e5;
  const F = (typeof ACTIONS !== "undefined" && Array.isArray(ACTIONS) ? ACTIONS : []).filter((x) => x.at >= seit && !x.ok);
  const Fn = {};
  for (const a of F) Fn[a.name] = (Fn[a.name] || 0) + 1;
  L.push("Fehlgeschlagene oder abgelehnte Aktionen (7 Tage): " + (F.length ? Object.entries(Fn).map(([k, n]) => k + " " + n + "×").join(", ") : "keine"));
  const K = kennzahlen10(au, now).v;
  L.push("Kennzahlen (7 Tage): " + KZ10.map(([k, n]) => n + " " + (K[k] == null ? "unbekannt" : K[k])).join(" · "));
  const it = au && au.integrationstest;
  if (it) L.push("Integrationstest: " + it);
  const D = typeof decisionsList === "function" ? decisionsList() : [];
  L.push("Entscheidungen für dich: " + D.length + " (" + ENTSCH_REIHE.map((a) => ENTSCH_ART[a] + " " + D.filter((d) => entscheidungArt(d) === a).length).join(", ") + ")");
  L.push("Enthält keine Aufgaben-, Gedächtnis-, Chat-, Finanz- oder Kundeninhalte.");
  return L.map((s) => redact(s)).join("\n");
}

/* ---------- §27 persönliche Übersicht ---------- */
function persUebersicht(au, now = Date.now(), T = S) {
  const seit = now - 7 * 864e5;
  const A = (typeof ACTIONS !== "undefined" && Array.isArray(ACTIONS) ? ACTIONS : []).filter((x) => x.at >= seit && x.ok);
  const erledigt = A.filter((x) => x.by === "auto" && !/^(snapshot|sync|kpi|task\.fetch|agent\.zf_senden|lauf\.run)/.test(x.name)).length;
  const inc = typeof incidentZahlen === "function" ? incidentZahlen() : { offen: 0 };
  const posts = T.studio && typeof livePosts === "function" && typeof postReady === "function" ? livePosts(T).filter((p) => postReady(p)).length : 0;
  const BB = typeof belegBuendel === "function" ? belegBuendel(T) : { vorgaenge: 0, fehlt: {} };
  const belege = BB.vorgaenge || 0;
  const D = typeof decisionsList === "function" ? decisionsList(T) : [];
  const offenAgent = au && au.offen != null ? Number(au.offen) || 0 : null;
  return {
    erledigt,
    inBearbeitung: offenAgent,
    vorbereitet: posts + belege,
    entscheidung: D.length,
    einschraenkung: inc.offen || 0,
    // ab 2.58: Zusammensetzung der wartenden Arbeiten (nichts davon darf die AI selbst abschließen)
    teile: { beitraege: posts, belege, belegeFehlt: BB.fehlt || {} },
  };
}
/* ab 2.58: Warum warten diese Arbeiten? Je Art der Grund und die Grenze der Berechtigung – keine Zählung wird verändert.
   Beiträge: Veröffentlichen ist immer deine Entscheidung (externe Veröffentlichung). Belege: Buchen ist eine finanzielle
   Entscheidung; die AI hat die Entwürfe angelegt und Rechnung/Zahlungsbestätigung zusammengeführt (keine Doppelbuchung),
   fehlende Angaben stehen nur in der E-Mail bzw. im Beleg selbst. */
function persWartenGruende(P) {
  const t = (P && P.teile) || {};
  const G = [];
  if (t.belege) {
    const f = Object.entries(t.belegeFehlt || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => k + " " + n + "×").join(", ");
    G.push({ k: "belege", n: t.belege, art: "finanzielle Entscheidung", t: pl(t.belege, "Beleg-Vorgang", "Beleg-Vorgänge") + " im Monatsabschluss (Rechnung und Zahlungsbestätigung bereits zusammengeführt)" + (f ? "; es fehlen " + f : "") + ". Buchen nur durch dich." });
  }
  if (t.beitraege) G.push({ k: "beitraege", n: t.beitraege, art: "Veröffentlichung", t: pl(t.beitraege, "Beitrag ist", "Beiträge sind") + " fertig geprüft. Veröffentlichen nur durch dich." });
  return G;
}
const PERS_NAME = { erledigt: "Erledigt (7 Tage)", inBearbeitung: "In Bearbeitung (Agent)", vorbereitet: "Vorbereitet, wartet auf dich", entscheidung: "Entscheidung nötig", einschraenkung: "Technische Einschränkung" };
function persUebersichtHtml(au) {
  const P = persUebersicht(au);
  return `<div class="card" id="persUebersicht"><b>Dein Überblick</b>${Object.entries(PERS_NAME).map(([k, n]) => `<div class="kv" data-pu="${k}"><span class="lbl">${esc(n)}</span><b class="zahl">${P[k] == null ? "unbekannt" : esc(String(P[k]))}</b></div>`).join("")}${persWartenGruende(P).map((g) => `<div class="mut" data-pu-warum="${g.k}" style="font-size:13px">${esc(g.n + " × " + g.art + ": " + g.t)}</div>`).join("")}<div class="mut" id="persAbgrenzung" style="font-size:13px">„Entscheidung nötig“ zählt die Entscheidungen in der App; Entscheidungsvorlagen des Agenten stehen im Eingang des Hintergrund-Agenten und werden dort getrennt gezählt.</div><div class="row"><button class="s" data-a="diagKopieren">Diagnosebericht kopieren</button></div></div>`;
}

/* ---------- §16/§20 fertige Überarbeitungen statt Empfehlungen ----------
   Die AI bereitet für Entwürfe eine korrigierte Fassung vor (Satz mit unbestätigtem Anmeldeweg bzw. Registrierungs-/Download-
   Aufforderung vor der Veröffentlichung der Kunden-App entfernt, Website-Hinweis ergänzt). Übernommen wird sie nur durch dich
   (ein Tipp, Rückgängig-Punkt); der Beitrag bleibt Entwurf. Die Kategorie-Freigabe „Entwürfe aufräumen“ wird dafür NICHT
   erweitert – Inhalte ändert die AI nie selbst. */
const UEB_CTA = /registrier|jetzt anmelden|melde dich (jetzt )?an|lade die app|app herunterladen|im app ?store/i;
function entwurfUeberarbeitung(p, T = S) {
  if (!p || p.status !== "entwurf" || p.demo || p.deleted || !T.studio) return null;
  const b = T.studio.brand || {};
  const appLive = typeof kundenAppLive === "function" ? kundenAppLive() : null;
  const c0 = String(p.caption || "");
  const saetze = c0.match(/[^.!?\n]+[.!?]*/g) || [];
  const weg = saetze.map((s) => s.trim()).filter((s) => s && ((b.signup && !signupOk(b) && s.includes(b.signup)) || (appLive !== true && UEB_CTA.test(s))));
  if (!weg.length) return null;
  let c = c0;
  for (const s of weg) c = c.replace(s, "");
  c = c.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const q = JSON.parse(JSON.stringify(p));
  q.caption = c;
  polishPost(q, T);
  // nur anbieten, wenn die Fassung wirklich besser ist: keine neuen Prüfhinweise, weniger Stilhinweise
  if ((q.warnings || []).length > (p.warnings || []).length || (q.hints || []).length >= (p.hints || []).length) return null;
  return { id: p.id, caption: q.caption, hashtags: q.hashtags, entfernt: weg, vorher: (p.hints || []).length, nachher: (q.hints || []).length };
}
function ueberarbeitungen(T = S) {
  if (!T.studio || typeof livePosts !== "function") return [];
  return livePosts(T)
    .filter((p) => p.status === "entwurf" && (!p.date || p.date >= today()))
    .map((p) => entwurfUeberarbeitung(p, T))
    .filter(Boolean);
}
function ueberarbeitungenHtml(T = S) {
  const U = ueberarbeitungen(T);
  if (!U.length) return "";
  const titel = (id) => (livePosts(T).find((p) => p.id === id) || {}).title || "Beitrag";
  return `<div class="card" id="stRevisionen"><b>Überarbeitete Fassungen bereit (${U.length})</b><div class="mut">Von der AI vorbereitet – du übernimmst mit einem Tipp; der Beitrag bleibt Entwurf und wird nicht freigegeben.</div>${U.slice(0, 5)
    .map((u) => `<div class="rev" data-id="${esc(u.id)}" style="margin-top:8px"><div><b>${esc(str(titel(u.id), 60))}</b></div><div class="mut">Entfernt: ${u.entfernt.map((s) => "„" + esc(str(s, 80)) + "“").join(", ")} · Stilhinweise ${u.vorher} → ${u.nachher}</div><div class="row"><button class="s p" data-a="stRevOk" data-id="${esc(u.id)}">Übernehmen</button><button class="s" data-a="stOpen" data-id="${esc(u.id)}">Ansehen</button></div></div>`)
    .join("")}</div>`;
}
async function ueberarbeitungUebernehmen(id, T = S) {
  const u = entwurfUeberarbeitung(livePosts(T).find((p) => p.id === id), T);
  if (!u) return { ok: false, error: "Keine Überarbeitung mehr nötig" };
  if (!(await makeUndoPoint("Vor Übernahme einer Überarbeitung"))) return { ok: false, error: "Rückgängig-Punkt nicht möglich. Nichts verändert." };
  const p = livePosts(T).find((x) => x.id === id);
  p.caption = u.caption;
  p.hashtags = u.hashtags;
  p.polished = ["Überarbeitung der AI übernommen (" + u.entfernt.length + " Satz/Sätze entfernt)"];
  checkPost(p, T);
  touch(p);
  return { ok: true };
}
