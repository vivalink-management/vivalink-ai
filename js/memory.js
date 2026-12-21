/* Gesprächsgedächtnis (ab 2.14) – baut auf dem bestehenden Gedächtnis auf (S.memory, Ende-zu-Ende-verschlüsselt
   synchronisiert, Verlauf über supersedes/supersededBy). Neu:
   - Art eines Eintrags (Fakt, Entscheidung, Ziel, Präferenz, Erfahrung, Erkenntnis, Annahme, Empfehlung) – optionales Feld
     „art“; ältere Einträge werden aus Bereich und Sicherheit abgeleitet.
   - Auswahl relevanter Erinnerungen je Frage, LOKAL und kostenlos (kein Modellaufruf, nicht das ganze Gedächtnis);
     nur nicht vertrauliche, aktive Einträge und nur, wenn der Bereich „Gedächtnis“ für die KI freigegeben ist.
   - Lernen aus Maßnahmen: Ergebnisse („wirksam“, „nicht wirksam“, „unklar“) fließen als Erfahrung ein.
   - Vorschläge zum Speichern aus den eigenen Nachrichten (lokal erkannt) bzw. auf Tippen per KI-Auswertung eines Chats.
     Nie automatisch gespeichert; Dubletten werden nicht vorgeschlagen; mögliche Widersprüche werden als Aktualisierung
     des alten Eintrags vorgeschlagen (der alte bleibt im Verlauf).
   - Pflege: veraltete, ungeprüfte und doppelte Einträge erkennen; Löschen mit Löschvermerk (synchronisiert). */
const MEM_ART = { fakt: "Fakt", entscheidung: "Entscheidung", ziel: "Ziel", praeferenz: "Präferenz", erfahrung: "Erfahrung", erkenntnis: "Erkenntnis", annahme: "Annahme", empfehlung: "Empfehlung" };
const MEM_ART_CAT = { entscheidung: "Entscheidung", ziel: "Ziele" };
const MEM_STALE_DAYS = { fakt: 180, annahme: 90, empfehlung: 90, erkenntnis: 365, erfahrung: 365, praeferenz: 365, ziel: 365, entscheidung: 730 };
const MEM_MAX_CHARS = 1500;
const memLive = (T = S) => (T.memory || []).filter((m) => m.active !== false && !m.deleted && !m.kind);
function memArt(m) {
  if (MEM_ART[m.art]) return m.art;
  // ältere Einträge: Ergebnis der Maßnahmenkontrolle ist eine Erfahrung, die KI-Wochenanalyse eine Einschätzung (keine Entscheidung/kein Ziel)
  if (m.measureId || (m.reason === "Maßnahmenkontrolle" && /^Maßnahme: /.test(m.title || ""))) return "erfahrung";
  if (m.src === "ki-aufgabe") return "erkenntnis";
  if (m.cat === "Entscheidung") return "entscheidung";
  if (m.cat === "Ziele") return "ziel";
  if (m.cat === "Problem") return "erkenntnis";
  return m.status === "estimate" ? "annahme" : "fakt";
}
function memAgeDays(m) {
  const d = m.date || (m.createdAt ? new Date(m.createdAt).toLocaleDateString("sv-SE") : "");
  return d ? Math.round((new Date(today() + "T12:00") - new Date(d + "T12:00")) / 864e5) : 0;
}
/* ab 2.53 (interne Arbeit ohne Freigabe – nur Analyse, keine Änderung): Ein Eintrag kündigt etwas Zukünftiges an
   („geplant“, „Termin“, „bis“ …), aber alle darin genannten Daten liegen mehr als 7 Tage zurück. Dann ist er vermutlich
   zeitlich überholt – unabhängig vom Alter des Eintrags. Erfahrungen und Entscheidungen beschreiben Vergangenes und
   bleiben ausgenommen. Ob die Angabe noch gilt, entscheidet nur der Gründer. */
const MEM_PLAN_RE = /\b(geplant|plan(?:en|t)|findet|stattfinden|soll(?:en)?|wird|werden|bis zum|bis spätestens|frist|termin|nächste[nrs]?|anstehend|vorgesehen|ab dem|startet|beginnt)\b/i;
function memTermineVorbei(m, t = today()) {
  if (["erfahrung", "entscheidung"].includes(memArt(m))) return false;
  const s = (m.title || "") + " " + (m.text || "");
  if (!MEM_PLAN_RE.test(s)) return false;
  const D = [];
  for (const x of s.matchAll(/\b(\d{1,2})\.(\d{1,2})\.(20\d{2})\b/g)) D.push(x[3] + "-" + x[2].padStart(2, "0") + "-" + x[1].padStart(2, "0"));
  for (const x of s.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g)) D.push(x[0]);
  const ok = D.filter((d) => !isNaN(new Date(d + "T12:00")));
  return ok.length > 0 && ok.every((d) => d < addDays(t, -7));
}
/* Prüfbedarf eines Eintrags: veraltet (nach Art oder weil die genannten Termine vorbei sind), ungeprüft */
function memCheck(m) {
  const out = [];
  const lim = (m.cat === "Kennzahl" ? 60 : MEM_STALE_DAYS[memArt(m)]) || 180;
  if (memAgeDays(m) > lim || memTermineVorbei(m)) out.push("veraltet?");
  if (m.status !== "confirmed") out.push("ungeprüft");
  return out;
}
/* Doppelte Einträge (gleiche Art, sehr ähnlicher Titel) */
/* ab 2.36: Titel nur einmal je Eintrag aufbereitet, Vergleich nur innerhalb derselben Art und Ergebnis zwischengespeichert,
   solange sich kein Eintrag ändert (vorher wurde bei 500 Einträgen jede Ansicht ~125 000-mal neu aufbereitet).
   Gleiche Regel wie similarTitle(): gleich, enthalten oder ≥ 60 % gemeinsame Wörter. */
let MEM_DUP_CACHE = { T: null, key: "", out: [] };
function memDupes(T = S) {
  const L = memLive(T);
  let sum = 0;
  for (const m of L) sum += (m.updatedAt || 0) + (m.title || "").length;
  const key = L.length + ":" + sum + ":" + (L[0] ? L[0].id : "") + ":" + (L.length ? L[L.length - 1].id : "");
  if (MEM_DUP_CACHE.T === T && MEM_DUP_CACHE.key === key) return MEM_DUP_CACHE.out;
  const byArt = {};
  for (const m of L) {
    const A = normTitle(m.title);
    (byArt[memArt(m)] = byArt[memArt(m)] || []).push({ m, A, W: new Set(A.split(" ")) });
  }
  const out = [];
  for (const G of Object.values(byArt))
    for (let i = 0; i < G.length; i++)
      for (let j = i + 1; j < G.length; j++) {
        const a = G[i],
          b = G[j];
        let hit;
        if (!a.A || !b.A) hit = a.A === b.A;
        else if (a.A === b.A || a.A.includes(b.A) || b.A.includes(a.A)) hit = true;
        else {
          let n = 0;
          for (const w of a.W) if (b.W.has(w)) n++;
          hit = n / Math.max(a.W.size, b.W.size) >= 0.6;
        }
        if (hit) out.push([a.m, b.m]);
      }
  // Reihenfolge wie bisher (nach Position in der Liste)
  const pos = new Map(L.map((m, i) => [m, i]));
  out.sort((x, y) => pos.get(x[0]) - pos.get(y[0]) || pos.get(x[1]) - pos.get(y[1]));
  MEM_DUP_CACHE = { T, key, out };
  return out;
}
/* ---------- Auswahl relevanter Erinnerungen (lokal) ---------- */
const MEM_STOP = new Set("aber alle allem auch dann dass dein deine denn dich dies diese dieser doch dort durch eine einem einen einer eines etwas für habe haben hast hier ihre immer jetzt kann kannst können mein meine mehr mich mir mit nach nicht noch oder sehr sein sich sind soll sollen sollte sollten über und unser unsere vielleicht vivalink was weil welche welcher wenn werden wieder wird wir wie würde würdest zum zur bitte gerade schon".split(" "));
const memWords = (t) => [...new Set(String(t || "").toLowerCase().split(/[^0-9a-zäöüß]+/).filter((w) => w.length >= 4 && !MEM_STOP.has(w)).map((w) => w.slice(0, 6)))];
const MEM_WORDS = new WeakMap(); // ab 2.37: Wortliste je Eintrag, solange er unverändert ist
function memWordsOf(m) {
  let c = MEM_WORDS.get(m);
  if (!c || c.u !== m.updatedAt || c.l !== (m.text || "").length || c.t !== m.title) MEM_WORDS.set(m, (c = { u: m.updatedAt, l: (m.text || "").length, t: m.title, w: memWords(m.title + " " + m.text + " " + m.cat + " " + (m.reason || "") + " " + (m.result || "")) }));
  return c.w;
}
function memScore(m, words) {
  if (!words.length) return 0;
  const hay = memWordsOf(m);
  const hit = words.filter((w) => hay.includes(w)).length;
  if (!hit) return 0;
  const art = memArt(m);
  return hit * 2 + (["entscheidung", "ziel", "praeferenz", "erfahrung"].includes(art) ? 1.5 : 0) + (m.status === "confirmed" ? 1 : 0) - Math.min(2, memAgeDays(m) / 365);
}
function memLine(m) {
  const art = memArt(m);
  const chk = memCheck(m);
  return `- [${MEM_ART[art]}${m.date ? ", " + fmt(m.date) : ""}${m.status === "confirmed" ? ", bestätigt" : ", ungeprüft"}${chk.includes("veraltet?") ? ", VIELLEICHT VERALTET" : ""}] ${m.title}${m.text ? ": " + m.text.replace(/\s+/g, " ").slice(0, 400) : memIncomplete(m) ? " (INHALT FEHLT – nichts ergänzen, beim Gründer nachfragen)" : ""}${m.reason ? " (Grund: " + m.reason.slice(0, 120) + ")" : ""}${m.result ? " (Ergebnis: " + m.result.slice(0, 120) + ")" : ""}`;
}
/* Erfahrungen aus Maßnahmen mit Ergebnis (aus den Aufgaben) */
function memMeasures(T = S) {
  return (T.tasks || [])
    .filter((x) => !x.deleted && x.measure && x.measure.outcome)
    .sort((a, b) => (b.measure.checkAt || "").localeCompare(a.measure.checkAt || ""))
    .slice(0, 6)
    .map((x) => `- [Erfahrung aus Maßnahme, Prüfung ${fmt(x.measure.checkAt)}] ${x.title}: ${x.measure.outcome === "wirksam" ? "hat gewirkt" : x.measure.outcome === "nicht-wirksam" ? "hat NICHT gewirkt" : "Wirkung unklar"}${typeof measureLine === "function" ? " – " + measureLine(x, T) : ""}`);
}
/* Kontext für die KI: höchstens MEM_MAX_CHARS, nur Freigegebenes, nichts Vertrauliches, nichts Doppeltes zum Profil */
function memContext(text, history, cfg, mode, profile = "") {
  const parts = [];
  if (cfg.freigaben.gedaechtnis) {
    const words = memWords(text + " " + history.filter((m) => m.role === "user").slice(-2).map((m) => m.text).join(" "));
    const L = memLive().filter((m) => !m.private && !(profile && profile.includes(m.title)));
    let sel = L.map((m) => [m, memScore(m, words)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    // Beratung ohne Treffer: die neuesten bestätigten Entscheidungen und Ziele (frühere Entscheidungen berücksichtigen)
    if (mode === "beratung")
      for (const m of L.filter((x) => ["entscheidung", "ziel", "praeferenz"].includes(memArt(x)) && x.status === "confirmed").sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 3)) if (!sel.includes(m)) sel.push(m);
    for (const m of sel.slice(0, 6)) parts.push(memLine(m));
  }
  if (cfg.freigaben.aufgaben && (mode === "beratung" || mode === "analyse")) parts.push(...memMeasures());
  let out = "",
    n = 0;
  for (const p of parts) {
    if (out.length + p.length + 1 > MEM_MAX_CHARS) break;
    out += (out ? "\n" : "") + p;
    n++;
  }
  return { text: out, n };
}
/* ---------- Vorschläge aus eigenen Nachrichten (lokal, kostenlos) ---------- */
const MEM_SIGNAL = [
  ["entscheidung", /\b(wir haben (uns )?(entschieden|beschlossen)|ich habe (mich )?(entschieden|beschlossen)|ab (jetzt|sofort|nächster woche|nächstem monat)|künftig|ab heute|wir machen (das|es) (so|jetzt)|entschieden:)/i],
  ["ziel", /\b(unser|mein) (ziel|hauptziel) (ist|sind|lautet)|wir wollen (bis|im|in den)|ich will (bis|im)|bis (ende|mitte) (des jahres|\w+ 20\d\d)/i],
  ["praeferenz", /\b(ich (bevorzuge|möchte (lieber|keine?n?|nicht)|will (keine?n?|nicht))|wir (wollen|machen) (keine?n?|nicht)|mir ist wichtig|für mich ist wichtig|lieber (nicht|kein))/i],
  ["erfahrung", /\b(hat (gut |sehr gut |super )?(funktioniert|geklappt)|hat (nicht|kaum) (funktioniert|geklappt)|haben (wir )?(gemerkt|festgestellt|erfahren)|die erfahrung (zeigt|war)|beim letzten (meetup|treffen))/i],
  ["erkenntnis", /\b(ich habe (gelernt|erkannt|festgestellt)|mir ist aufgefallen|wichtig(e)? erkenntnis)/i],
];
const MEM_QUESTION = /\?\s*$/;
function memCandidatesFromText(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (t.length < 15 || MEM_QUESTION.test(t) || IN_NEG.test(t)) return [];
  const out = [];
  // jeder Satz einzeln (ein Satz kann eine Entscheidung enthalten, der Rest eine Frage)
  for (const sent of t.split(/(?<=[.!])\s+/)) {
    if (MEM_QUESTION.test(sent) || sent.length < 15) continue;
    const hit = MEM_SIGNAL.find(([, re]) => re.test(sent));
    if (!hit) continue;
    const art = hit[0];
    const title = sent.replace(/^(also|übrigens|ok|okay|gut|ja)[,:]?\s+/i, "").replace(/[.!]+$/, "").slice(0, 140);
    out.push({ art, cat: MEM_ART_CAT[art] || memGuessCat(sent), title: title.charAt(0).toUpperCase() + title.slice(1), text: str(sent.replace(/^(also|übrigens|ok|okay|gut|ja)[,:]?\s+/i, ""), 2000) }); // ab 2.22: vollständiger Satz als Inhalt
  }
  return out.slice(0, 2);
}
function memGuessCat(t) {
  const x = t.toLowerCase();
  return /instagram|beitrag|post|reel|stor/.test(x) ? "Instagram" : /meetup|treffen|termin|ort|café|cafe/.test(x) ? "Meetup" : /preis|kosten|budget|€|euro|zahlung/.test(x) ? "Finanzen" : /website|webseite/.test(x) ? "Webseite" : /app|rork|supabase/.test(x) ? "App" : /werb|marketing|flyer|kooperation|partner/.test(x) ? "Marketing" : "Geschäftsmodell";
}
/* ---------- Vorschläge aus dem KI-Chat vervollständigen und prüfen (ab 2.22) ----------
   Ursache des Fehlers bis 2.21: Das Werkzeug „merken_vorschlagen“ kannte nur einen Titel; die App setzte den Inhalt
   leer und die Kategorie fest auf „Entscheidung“. Ein Ziel war dadurch weder als Ziel erkennbar noch inhaltlich abrufbar.
   Jetzt: Inhalt ist Pflicht; fehlt er, wird er nur aus den EIGENEN Worten des Gründers übernommen (nie erfunden);
   sonst bleibt der Vorschlag unvollständig und lässt sich erst nach dem Ergänzen speichern. Art und Kategorie werden
   aus Titel und Inhalt erkannt, wenn das Modell keine gültige Art liefert. */
const MEM_ZIEL_RE = /(?<![a-zäöüß])(unternehmens|haupt|jahres|quartals|monats|wochen|teil|zwischen|etappen|umsatz|wachstums|operative[sn]?\s+|aktuelle[sn]?\s+|wichtigste[sn]?\s+)?(?<!er)ziel(e|en|s|setzung)?(?![a-zäöüß])|\bwir wollen bis\b|\bbis (ende|mitte|anfang) (des jahres|\w+ 20\d\d)/i;
function memDetectArt(t) {
  const x = String(t || "");
  const hit = MEM_SIGNAL.find(([, re]) => re.test(x));
  if (hit) return hit[0];
  if (MEM_ZIEL_RE.test(x)) return "ziel";
  if (/\b(entscheidung|entschieden|beschlossen|beschluss|festgelegt)\b/i.test(x)) return "entscheidung";
  if (/\b(bevorzug\w*|lieber|präferenz|mir ist wichtig)\b/i.test(x)) return "praeferenz";
  if (/\b(erfahrung|ha(t|ben) (gut |nicht |kaum )?(funktioniert|geklappt)|ha(t|ben) sich (nicht )?bewährt|(mehr|weniger) \S+ gebracht( als)?|lief (gut|schlecht|besser|schlechter))\b/i.test(x)) return "erfahrung";
  if (/\b(erkenntnis|gelernt|aufgefallen)\b/i.test(x)) return "erkenntnis";
  if (/\b(annahme|vermutlich|schätzung|geschätzt)\b/i.test(x)) return "annahme";
  return "fakt";
}
/* Inhalt aus der eigenen Nachricht des Gründers (Befehl entfernt, nur Aussagen, keine Fragen) */
function memFromUser(text) {
  const t = String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(bitte\s+)?(merk(e)?\s+dir|speicher(e)?(\s+(dir|im gedächtnis|als|das|folgendes))?|notier(e)?(\s+dir)?|halte?\s+fest|nimm\s+(ins|in das) gedächtnis( auf)?)\s*[:,]?\s*(dass\s+|folgendes\s*:?\s*)?/i, "");
  const sents = t.split(/(?<=[.!?])\s+/).filter((x) => x && !/\?\s*$/.test(x));
  return sents.join(" ").trim();
}
const memNorm = (x) => String(x || "").toLowerCase().replace(/[^0-9a-zäöüß]+/g, " ").trim();
/* Kurzer Titel aus einer Aussage: Teil vor dem Doppelpunkt, sonst die ersten Wörter */
function memTitleOf(t) {
  const x = String(t || "").trim();
  const c = x.match(/^([^:]{4,80}):\s*\S/);
  let ti = c ? c[1].replace(/^(unser(e[sn]?)?|mein(e[sn]?)?|das|die|der)\s+/i, "") : x.split(/\s+/).slice(0, 10).join(" ");
  ti = ti.replace(/[.,;:!]+$/, "");
  return str(ti.charAt(0).toUpperCase() + ti.slice(1), 120);
}
function memProposal(a, userText = "") {
  const o = a && typeof a === "object" ? a : {};
  let title = String(o.title || "").replace(/\s+/g, " ").trim();
  let text = String(o.text || "").replace(/\s+/g, " ").trim();
  let quelle = text ? o.quelle || "ki" : "";
  const own = memFromUser(userText);
  // Inhalt fehlt oder wiederholt nur den Titel: eigene Worte des Gründers verwenden, wenn sie mehr als den Titel enthalten
  if ((!text || memNorm(text) === memNorm(title)) && own && memNorm(own) !== memNorm(title) && memNorm(own).length > memNorm(title).length) {
    text = own;
    quelle = "eigene Worte";
  }
  // Titel ist selbst eine vollständige Aussage („Keine bezahlte Werbung im ersten Jahr“): er ist der Inhalt (nichts erfunden)
  if (!text && title && !memIncomplete({ title })) {
    text = title;
    quelle = "Titel";
  }
  if (!title && text) title = memTitleOf(text);
  const art = MEM_ART[o.art] ? o.art : memDetectArt(title + " " + text);
  const cat = MEM_ART_CAT[art] || (CATS.includes(o.cat) && o.cat !== "Entscheidung" ? o.cat : memGuessCat(title + " " + text));
  const fehlt = !title ? "Titel" : !text || memNorm(text).length < 3 ? "Inhalt" : "";
  const out = { ...o, title: str(title, 200), text: str(text, 2000), art, cat, quelle, fehlt };
  if (!fehlt) delete out.fehlt;
  return out;
}
/* Bestehende Einträge ohne verwertbaren Inhalt (z. B. aus dem Fehler bis 2.21): nur der Titel als Überschrift, kein
   Inhalt. Werden markiert und gemeldet – nie automatisch ergänzt. */
function memIncomplete(m) {
  if (!m || m.kind || m.deleted || m.active === false) return false;
  if (String(m.text || "").trim() || String(m.result || "").trim()) return false;
  const t = String(m.title || "").trim();
  if (!t) return true;
  if (/\d/.test(t) || t.split(/\s+/).length > 8) return false;
  if (/[.!]$/.test(t)) return false; // ausformulierter Satz
  // Aussage mit Verb oder Verneinung = in sich vollständig („Meetups immer dienstags“, „Keine bezahlte Werbung“)
  if (/\b(ist|sind|war|wird|werden|haben|hat|machen|macht|wollen|will|soll|sollen|bleibt|gilt|nicht|kein|keine|keinen|nie|immer|ab|bis|statt|nur|lieber|zuerst)\b/i.test(t)) return false;
  // Handlungssatz mit Verb am Ende („Kooperation mit dem Sportverein testen“); Überschriften enden auf ein Substantiv (groß)
  const w = t.split(/\s+/);
  if (w.length >= 3 && /^[a-zäöüß]+$/.test(w[w.length - 1])) return false;
  return true;
}
/* ab 2.37: mögliche Widersprüche = sehr ähnliche Überschrift (gleiche Art), aber andere Zahl, anderer Tag oder Verneinung.
   Gleichlautende Paare bleiben Dubletten (Gedächtnis pflegen). Einträge ohne Inhalt zählen nicht. */
let MEM_WID_CACHE = { T: null, key: "", out: [] };
function memWidersprueche(T = S) {
  // gleiches Thema = gleiche Art und gleiche (normalisierte) Überschrift – ein Durchlauf statt Paarvergleich; Überschriften mit
  // anderer Zahl („Eintrag 1“/„Eintrag 2“) sind verschiedene Themen, kein Widerspruch
  const L = memLive(T);
  let sum = 0;
  for (const m of L) sum += (m.updatedAt || 0) + (m.title || "").length + (m.text || "").length;
  const key = L.length + ":" + sum;
  if (MEM_WID_CACHE.T === T && MEM_WID_CACHE.key === key) return MEM_WID_CACHE.out;
  const G = new Map();
  for (const m of L) {
    if (memIncomplete(m)) continue;
    const k = memArt(m) + "|" + normTitle(m.title);
    (G.get(k) || G.set(k, []).get(k)).push(m);
  }
  const out = [];
  for (const g of G.values()) {
    if (g.length < 2) continue;
    const sig = g.map((m) => memSig(m.title + " " + (m.text || "")));
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (sig[i] !== sig[j]) out.push([g[i], g[j]]);
  }
  // ab 2.38: auch bei unterschiedlichen Überschriften – verwandte Einträge (gemeinsame Begriffe) gleicher Art, die für
  // dieselbe Größe (z. B. Mitglieder, Teilnehmer, €) verschiedene Werte nennen. Nur Hinweis, keine automatische Auflösung.
  const links = memLinks(T),
    seen = new Set(out.map(([a, b]) => a.id + "|" + b.id));
  for (const m of L) {
    if (memIncomplete(m) || !MEM_QUER_ART.has(memArt(m))) continue;
    const qa = memMengen(m);
    if (!qa.size) continue;
    for (const o of links.get(m.id) || []) {
      if (o === m || memArt(o) !== memArt(m) || memIncomplete(o) || normTitle(o.title) === normTitle(m.title)) continue;
      const k = m.id < o.id ? m.id + "|" + o.id : o.id + "|" + m.id;
      if (seen.has(k)) continue;
      const qb = memMengen(o);
      const ein = [...qa].filter(([u, v]) => qb.has(u) && qb.get(u) !== v).map(([u]) => u);
      if (ein.length) seen.add(k), out.push(Object.assign([m, o], { quer: ein[0] }));
    }
  }
  MEM_WID_CACHE = { T, key, out };
  return out;
}
const MEM_QUER_ART = new Set(["ziel", "entscheidung", "fakt", "praeferenz"]);
const MEM_EINHEIT = [
  [/mitglied/, "Mitglieder"],
  [/teilnehm/, "Teilnehmende"],
  [/nutzer|user/, "Nutzer"],
  [/registrier|anmeldung/, "Registrierungen"],
  [/follower/, "Follower"],
  [/€|euro/, "€"],
  [/prozent|%/, "%"],
];
/* Größen mit Wert aus einem Eintrag: Einheit → Zahl (erste Nennung) */
function memMengen(m) {
  const R = new Map();
  for (const x of String(m.title + " " + (m.text || "")).toLowerCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(€|%|[a-zäöüß]+)/g)) {
    const e = MEM_EINHEIT.find(([re]) => re.test(x[2]));
    if (e && !R.has(e[1])) R.set(e[1], x[1].replace(",", "."));
  }
  return R;
}
const memNeuer = (a, b) => ((a.date || "") + String(a.createdAt || 0).padStart(15, "0") >= (b.date || "") + String(b.createdAt || 0).padStart(15, "0") ? [a, b] : [b, a]);
/* Verwandte Einträge (gemeinsame Begriffe), einmal je Datenstand berechnet: id → [Eintrag, …] (höchstens 3) */
let MEM_LINK_CACHE = { key: null, map: null };
function memLinks(T = S) {
  const L = memLive(T);
  let sum = 0;
  for (const m of L) sum += (m.updatedAt || 0) + (m.title || "").length;
  const key = L.length + ":" + sum;
  if (MEM_LINK_CACHE.key === key && MEM_LINK_CACHE.T === T) return MEM_LINK_CACHE.map;
  const W = new Map(),
    idx = new Map();
  for (const m of L) {
    const w = memWordsOf(m);
    W.set(m, w);
    for (const x of w) (idx.get(x) || idx.set(x, []).get(x)).push(m);
  }
  const map = new Map();
  for (const m of L) {
    const n = new Map();
    for (const x of W.get(m)) {
      const hits = idx.get(x);
      if (hits.length > 12) continue; // zu allgemeiner Begriff
      for (const o of hits) if (o !== m) n.set(o, (n.get(o) || 0) + 1);
    }
    const r = [...n].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o]) => o);
    if (r.length) map.set(m.id, r);
  }
  MEM_LINK_CACHE = { key, T, map };
  return map;
}
function memFindings(add) {
  const W = memWidersprueche();
  if (W.length)
    add(
      "g-wid",
      "memory",
      W.some(([a, b]) => a.status === "confirmed" && b.status === "confirmed") ? 2 : 1,
      "fakt",
      pl(W.length, "möglicher Widerspruch", "mögliche Widersprüche") + " im Gedächtnis",
      "Prüfe, welche Angabe gilt. Die KI nutzt sonst beide.",
      W.slice(0, 4).map((p) => {
        const [n, o] = memNeuer(p[0], p[1]);
        return "„" + n.title + "“ (" + fmt(n.date) + ") ↔ „" + o.title + "“ (" + fmt(o.date) + ")" + (p.quer ? " – unterschiedliche Angabe zu „" + p.quer + "“" : "");
      }),
      "memory",
    );
  // ab 2.54: Dubletten (ohne Widersprüche) – Zusammenführung fertig vorbereitet, übernehmen nur mit einem Tipp des Gründers
  const D = memZusammenfuehren();
  if (D.length)
    add(
      "g-dup",
      "memory",
      1,
      "fakt",
      pl(D.length, "doppelter Gedächtniseintrag", "doppelte Gedächtniseinträge") + " – Zusammenführung vorbereitet",
      "Doppelte Einträge zusammenführen: der bleibende Eintrag behält alle Angaben, der andere wird als ersetzt markiert (bleibt im Verlauf).",
      D.slice(0, 4).map((d) => "„" + d.bleibt.title + "“ ← „" + d.weg.title + "“" + (d.neu.length ? " (+" + pl(d.neu.length, "Satz", "Sätze") + ")" : " (gleicher Inhalt)") + (d.bereit ? "" : " – " + d.grund)),
      "memory",
    );
  const L = memLive().filter(memIncomplete);
  if (!L.length) return;
  add("g-leer", "memory", 2, "fakt", pl(L.length, "Gedächtniseintrag", "Gedächtniseinträge") + " ohne Inhalt", "Ergänze den Inhalt unter „Ändern“ oder lösche den Eintrag. Die KI kennt sonst nur die Überschrift – sie ergänzt nichts selbst.", L.slice(0, 5).map((m) => "„" + m.title + "“ (" + MEM_ART[memArt(m)] + " · " + m.cat + ")"), "memory");
}
/* ab 2.54: Zusammenführung doppelter Gedächtniseinträge vollständig vorbereiten (B: interne Arbeit).
   Grundlage: memDupes (gleiche Art, sehr ähnliche Überschrift). Ausgenommen sind Widersprüche (memWidersprueche bzw.
   abweichende Zahlen, Wochentage oder Verneinung) – die bleiben Analyse; welche Angabe gilt, entscheidet nur der Gründer.
   Bleibender Eintrag: bestätigt vor unbestätigt, sonst der neuere. Sätze des anderen, die im bleibenden fehlen, werden
   angehängt – nur wenn beide denselben Status haben (nie gelangt unbestätigter Inhalt in einen bestätigten Eintrag).
   Jeder Eintrag höchstens in einer Zusammenführung. Ändert nichts; anwenden nur über die vorbereitete Lösung „g-dup“. */
const memSaetze = (x) => String(x || "").split(/(?<=[.!?])\s+|\n+/).map((z) => z.trim()).filter(Boolean);
function memZusammenfuehren(T = S) {
  const wid = new Set(memWidersprueche(T).map(([a, b]) => [a.id, b.id].sort().join("|")));
  const benutzt = new Set();
  const out = [];
  for (const [a, b] of memDupes(T)) {
    if (benutzt.has(a.id) || benutzt.has(b.id) || memIncomplete(a) || memIncomplete(b)) continue;
    if (wid.has([a.id, b.id].sort().join("|"))) continue;
    const ganz = (m) => m.title + " " + (m.text || "");
    if (memDiffers(ganz(a), ganz(b))) continue; // abweichende Zahlen/Tage/Verneinung: möglicher Widerspruch, nur Analyse
    const conf = (m) => m.status === "confirmed";
    const [bleibt, weg] = conf(a) !== conf(b) ? (conf(a) ? [a, b] : [b, a]) : memNeuer(a, b);
    const da = memSaetze(bleibt.text).map(memNorm);
    const neu = memSaetze(weg.text).filter((z) => memNorm(z) && !da.some((d) => d.includes(memNorm(z))));
    const basis = String(bleibt.text || "").trim();
    const text = neu.length ? basis + (basis ? " " : "") + neu.join(" ") : bleibt.text || "";
    const zuLang = text.length > MEM_MAX_CHARS; // nie kürzen (Angaben gingen verloren)
    const bereit = !zuLang && (!neu.length || bleibt.status === weg.status);
    benutzt.add(a.id), benutzt.add(b.id);
    out.push({ bleibt, weg, neu, text, bereit, grund: bereit ? "" : zuLang ? "zusammen länger als " + MEM_MAX_CHARS + " Zeichen – bitte selbst kürzen" : "„" + weg.title + "“ hat einen anderen Status und enthält zusätzliche Angaben – erst prüfen oder Angaben selbst übernehmen" });
  }
  return out;
}
/* Abgleich mit vorhandenem Wissen: Dublette (nicht vorschlagen) oder möglicher Widerspruch/Aktualisierung */
function memMatch(c, T = S) {
  const L = memLive(T);
  // Eintrag ohne Inhalt (Fehler bis 2.21) ist keine Dublette: der neue Vorschlag ersetzt ihn (nur nach Bestätigung)
  const leer = c.text && L.find((m) => memIncomplete(m) && similarTitle(m.title, c.title));
  if (leer) return { conflict: leer };
  const dup = L.find((m) => !memIncomplete(m) && similarTitle(m.title, c.title) && !memDiffers(m.title + " " + m.text, c.title + " " + c.text));
  if (dup) return { dup };
  const words = memWords(c.title);
  const related = L.filter((m) => memArt(m) === c.art || m.cat === c.cat)
    .map((m) => [m, words.filter((w) => memWords(m.title + " " + m.text).includes(w)).length / Math.max(3, words.length)])
    .filter((x) => x[1] >= 0.34)
    .sort((a, b) => b[1] - a[1]);
  const conflict = related.find(([m]) => memDiffers(m.title + " " + m.text, c.title + " " + c.text));
  return conflict ? { conflict: conflict[0] } : {};
}
/* Unterscheiden sich zwei Aussagen in Zahlen, Wochentagen oder Verneinung? (Hinweis auf Widerspruch/Aktualisierung) */
/* Merkmale eines Textes für den Vergleich: Zahlen und Tage als Mengen (dieselbe Zahl bzw. derselbe Tag in Titel und Inhalt
   ist kein Unterschied, ab 2.22) und Verneinung */
function memSig(x) {
  const nums = [...new Set(x.match(/\d+(?:[.,]\d+)?/g) || [])].sort().join("|");
  const days = [...new Set(x.toLowerCase().match(/montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|wöchentlich|monatlich|täglich/g) || [])].sort().join("|");
  return nums + "#" + days + "#" + (/\b(nicht|kein|keine|keinen|nie)\b/i.test(x) ? 1 : 0);
}
function memDiffers(a, b) {
  return memSig(a) !== memSig(b);
}
/* Vorschläge für die Antwort im Chat (als Auftrag „memory.add“ mit Status „vorschlag“ – Speichern nur durch Tippen) */
function memSuggestions(text, via) {
  const out = [];
  for (const c of memCandidatesFromText(text)) {
    const mt = memMatch(c);
    if (mt.dup) continue;
    const args = { title: c.title, text: c.text, cat: c.cat, art: c.art, ...(mt.conflict ? { replaces: mt.conflict.id } : {}) };
    out.push({
      args,
      note:
        (mt.conflict ? `Möglicher Widerspruch zu „${str(mt.conflict.title, 100)}“ – übernehmen ersetzt den alten Eintrag (bleibt im Verlauf). ` : `Erkannt als ${MEM_ART[c.art]} – ins Gedächtnis übernehmen? `) +
        (via === "voice" ? "Bitte auf dem Bildschirm bestätigen." : "Gespeichert wird nur, wenn du tippst."),
    });
  }
  return out;
}
/* Speichern eines bestätigten Vorschlags (aus runAction): neuer Eintrag; bei Ersetzen bleibt der alte im Verlauf */
function memCreate(a) {
  // in sich vollständige Aussage als Titel ohne Inhalt: Titel ist der Inhalt (wie memProposal); reine Überschrift → abgelehnt
  if (String(a.title || "").trim() && !String(a.text || "").trim() && !memIncomplete({ title: a.title })) a = { ...a, text: String(a.title).trim() };
  if (!String(a.title || "").trim() || !String(a.text || "").trim()) throw new Error("Inhalt fehlt – nichts gespeichert");
  const art = MEM_ART[a.art] ? a.art : "fakt";
  const n = { id: uid(), cat: CATS.includes(a.cat) ? a.cat : MEM_ART_CAT[art] || "Entscheidung", art, title: str(a.title, 200), text: str(a.text, 2000), status: a.status === "estimate" || ["annahme", "empfehlung"].includes(art) ? "estimate" : "confirmed", date: today(), reason: str(a.reason || "aus dem KI-Chat übernommen (bestätigt durch Tippen)", 500), result: "", private: false, active: true, createdAt: Date.now(), dev: S.dev };
  if (typeof pw === "function" && pw(n.title + " " + n.text)) n.private = true; // Personendaten → vertraulich
  const old = a.replaces && S.memory.find((m) => m.id === a.replaces && m.active !== false && !m.deleted);
  if (old) {
    n.supersedes = old.id;
    n.changeReason = "Neue Information aus dem Chat (bestätigt durch Tippen)";
    old.active = false;
    old.supersededBy = n.id;
    touch(old);
  }
  touch(n);
  S.memory.push(n);
  return n;
}
/* Löschen: Löschvermerk (synchronisiert), Eintrag verschwindet aus Anzeige, Auswahl und Profil-Entwurf */
function memDelete(id) {
  const m = S.memory.find((x) => x.id === id);
  if (!m) return false;
  m.deleted = true;
  m.active = false;
  touch(m);
  logAction("memory.delete", "gruender", true, "Gedächtniseintrag gelöscht");
  return true;
}
/* ---------- KI-Auswertung eines Chats (nur auf Tippen; ein Modellaufruf) ---------- */
async function memExtractKi(chat) {
  const M = chatMsgs(chat.id).slice(-16);
  if (M.length < 2) return { ok: false, error: "Zu wenig Inhalt" };
  const conv = M.map((m) => (m.role === "user" ? "Gründer: " : "KI: ") + (m.role === "user" || m.engine === "ki" ? (m.role === "user" ? m.text : kiHistText(m)) : "(Antwort des lokalen Assistenten – nicht übermittelt)").slice(0, 700)).join("\n").slice(0, 6500);
  const sys = `Du wertest ein Gespräch des Gründers von Vivalink mit seinem Management-Assistenten aus. Finde höchstens 5 Informationen, die dauerhaft gemerkt werden sollten: Entscheidungen, Ziele, Präferenzen, Erfahrungen und Erkenntnisse DES GRÜNDERS sowie wichtige Fakten. Empfehlungen der KI nur, wenn der Gründer sie angenommen hat. Nichts erfinden; keine Namen oder Kontaktdaten. Antworte NUR mit JSON: {"eintraege":[{"art":"entscheidung|ziel|praeferenz|erfahrung|erkenntnis|fakt|annahme","titel":"kurz, max. 12 Wörter","text":"1–2 Sätze","grund":"Begründung, falls genannt"}]}`;
  const j = await kiCall("/v1/ki/chat", { messages: [{ role: "system", content: sys }, { role: "user", content: conv }] });
  let list = [];
  try {
    const raw = String(j.text || "");
    list = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)).eintraege || [];
  } catch {
    return { ok: false, error: "Die KI hat keine auswertbare Liste geliefert" };
  }
  const out = [];
  for (const e of list.slice(0, 5)) {
    const art = MEM_ART[e.art] ? e.art : "fakt";
    const c = { art, cat: MEM_ART_CAT[art] || memGuessCat(e.titel + " " + e.text), title: str(e.titel, 140), text: str(e.text, 400), reason: str(e.grund, 300) };
    if (!c.title || c.title.length < 4) continue;
    if (!c.text.trim()) {
      if (memIncomplete({ title: c.title })) continue; // nur eine Überschrift ohne Inhalt: nicht vorschlagen (nichts erfinden)
      c.text = c.title;
    }
    const mt = memMatch(c);
    if (mt.dup) continue;
    if (mt.conflict) c.replaces = mt.conflict.id;
    out.push({ ...c, conflictTitle: mt.conflict ? mt.conflict.title : "" });
  }
  return { ok: true, list: out };
}
let MEM_EXTRACT = [];
function memExtractSheet(list, head = "Erkenntnisse aus dem Gespräch", sub = "Vorschläge der KI") {
  MEM_EXTRACT = list;
  sheet(`<h1>${esc(head)}</h1><p class="mut">${esc(sub)} – gespeichert wird nur, was du ankreuzt und übernimmst. Dubletten sind bereits aussortiert.</p>${
    list.length
      ? list.map((c, i) => `<label class="card" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" class="mx" data-i="${i}" checked style="width:auto;margin-top:4px"><span><b>${esc(c.title)}</b> <span class="chip">${esc(MEM_ART[c.art])}</span>${c.text ? `<span class="mut" style="display:block">${esc(c.text)}</span>` : ""}${c.conflictTitle ? `<span class="mut" style="display:block;color:var(--warn)">Ersetzt (möglicher Widerspruch): „${esc(c.conflictTitle)}“</span>` : ""}</span></label>`).join("") + '<div class="row"><button class="p" data-a="chatMemXSave">Angekreuzte übernehmen</button><button data-a="close">Nichts übernehmen</button></div>'
      : '<p>Keine neuen dauerhaft wichtigen Informationen gefunden.</p><button data-a="close">Schließen</button>'
  }`);
}
