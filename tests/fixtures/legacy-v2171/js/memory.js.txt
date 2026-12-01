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
/* Prüfbedarf eines Eintrags: veraltet (nach Art), ungeprüft (Einschätzung/unbekannt) */
function memCheck(m) {
  const out = [];
  const lim = (m.cat === "Kennzahl" ? 60 : MEM_STALE_DAYS[memArt(m)]) || 180;
  if (memAgeDays(m) > lim) out.push("veraltet?");
  if (m.status !== "confirmed") out.push("ungeprüft");
  return out;
}
/* Doppelte Einträge (gleiche Art, sehr ähnlicher Titel) */
function memDupes(T = S) {
  const L = memLive(T),
    out = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (memArt(L[i]) === memArt(L[j]) && similarTitle(L[i].title, L[j].title)) out.push([L[i], L[j]]);
  return out;
}
/* ---------- Auswahl relevanter Erinnerungen (lokal) ---------- */
const MEM_STOP = new Set("aber alle allem auch dann dass dein deine denn dich dies diese dieser doch dort durch eine einem einen einer eines etwas für habe haben hast hier ihre immer jetzt kann kannst können mein meine mehr mich mir mit nach nicht noch oder sehr sein sich sind soll sollen sollte sollten über und unser unsere vielleicht vivalink was weil welche welcher wenn werden wieder wird wir wie würde würdest zum zur bitte gerade schon".split(" "));
const memWords = (t) => [...new Set(String(t || "").toLowerCase().split(/[^0-9a-zäöüß]+/).filter((w) => w.length >= 4 && !MEM_STOP.has(w)).map((w) => w.slice(0, 6)))];
function memScore(m, words) {
  if (!words.length) return 0;
  const hay = memWords(m.title + " " + m.text + " " + m.cat + " " + (m.reason || "") + " " + (m.result || ""));
  const hit = words.filter((w) => hay.includes(w)).length;
  if (!hit) return 0;
  const art = memArt(m);
  return hit * 2 + (["entscheidung", "ziel", "praeferenz", "erfahrung"].includes(art) ? 1.5 : 0) + (m.status === "confirmed" ? 1 : 0) - Math.min(2, memAgeDays(m) / 365);
}
function memLine(m) {
  const art = memArt(m);
  const chk = memCheck(m);
  return `- [${MEM_ART[art]}${m.date ? ", " + fmt(m.date) : ""}${m.status === "confirmed" ? ", bestätigt" : ", ungeprüft"}${chk.includes("veraltet?") ? ", VIELLEICHT VERALTET" : ""}] ${m.title}${m.text ? ": " + m.text.replace(/\s+/g, " ").slice(0, 200) : ""}${m.reason ? " (Grund: " + m.reason.slice(0, 120) + ")" : ""}${m.result ? " (Ergebnis: " + m.result.slice(0, 120) + ")" : ""}`;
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
    out.push({ art, cat: MEM_ART_CAT[art] || memGuessCat(sent), title: title.charAt(0).toUpperCase() + title.slice(1), text: "" });
  }
  return out.slice(0, 2);
}
function memGuessCat(t) {
  const x = t.toLowerCase();
  return /instagram|beitrag|post|reel|stor/.test(x) ? "Instagram" : /meetup|treffen|termin|ort|café|cafe/.test(x) ? "Meetup" : /preis|kosten|budget|€|euro|zahlung/.test(x) ? "Finanzen" : /website|webseite/.test(x) ? "Webseite" : /app|rork|supabase/.test(x) ? "App" : /werb|marketing|flyer|kooperation|partner/.test(x) ? "Marketing" : "Geschäftsmodell";
}
/* Abgleich mit vorhandenem Wissen: Dublette (nicht vorschlagen) oder möglicher Widerspruch/Aktualisierung */
function memMatch(c, T = S) {
  const L = memLive(T);
  const dup = L.find((m) => similarTitle(m.title, c.title) && !memDiffers(m.title + " " + m.text, c.title + " " + c.text));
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
function memDiffers(a, b) {
  const nums = (x) => (x.match(/\d+(?:[.,]\d+)?/g) || []).join("|");
  const days = (x) => (x.toLowerCase().match(/montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|wöchentlich|monatlich|täglich/g) || []).sort().join("|");
  const neg = (x) => /\b(nicht|kein|keine|keinen|nie)\b/i.test(x);
  return nums(a) !== nums(b) || days(a) !== days(b) || neg(a) !== neg(b);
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
