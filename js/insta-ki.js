/* ab 2.61: Instagram-Beiträge mit der eigenen KI schreiben (KI-Worker der App, kostenloses Kontingent) statt den
   Auftrag von Hand in Claude oder ChatGPT einzufügen. Derselbe Auftrag wie „Auftrag kopieren“ (studioPrompt), dieselben
   Prüfungen (importPlan → makePost/checkPost/polishPost: erfundene Angaben, Anmeldeweg, Floskeln, Doppelungen).
   Grenzen:
   - höchstens IK.maxBeitraege Termine je Aufruf (Antwortlänge des Workers);
   - nur Beiträge für die angefragten Termine werden übernommen;
   - Ergebnis sind ausschließlich Entwürfe – nichts wird freigegeben, veröffentlicht oder gesendet.
   Ohne eingeschaltete KI-Gegenstelle bleibt der bisherige Weg (Auftrag kopieren) unverändert. */
const IK = { maxBeitraege: 2, nachricht: 7600, letzte: null, busy: false };
const IK_QUELLE = "eigene-ki";

/* Auftrag in zwei Nachrichten (je höchstens IK.nachricht Zeichen; der Worker lehnt mehr als 8.000 ab):
   Regeln als Systemnachricht, Fakten/Termine/bisherige Beiträge als Nutzernachricht. Zu lang → zuerst die ältesten
   „bisherigen Beiträge“ weglassen; Regeln, Fakten und Termine werden nie gekürzt (sonst null). */
function instaKiNachrichten(slots, T = S, ym = (slots[0] && slots[0].date ? slots[0].date.slice(0, 7) : today().slice(0, 7))) {
  const pr = studioPrompt(ym, T, slots);
  const i = pr.indexOf("\nFAKTEN\n");
  if (i < 0) return null;
  const sys = pr.slice(0, i).trim();
  let usr = pr.slice(i + 1).trim();
  if (sys.length > IK.nachricht) return null;
  const a = usr.indexOf("BISHERIGE BEITRÄGE (nicht wiederholen)\n");
  if (usr.length > IK.nachricht && a >= 0) {
    const kopf = usr.slice(0, a + "BISHERIGE BEITRÄGE (nicht wiederholen)\n".length);
    const rest = usr.slice(kopf.length);
    const e = rest.indexOf("\n\n");
    const L = (e >= 0 ? rest.slice(0, e) : rest).split("\n");
    const fuss = e >= 0 ? rest.slice(e) : "";
    while (L.length > 1 && (kopf + L.join("\n") + fuss).length > IK.nachricht) L.shift();
    usr = kopf + L.join("\n") + fuss;
  }
  if (usr.length > IK.nachricht) return null;
  return [
    { role: "system", content: sys },
    { role: "user", content: usr },
  ];
}
/* nur Beiträge für die angefragten Termine (Datum), höchstens einer je Termin */
function instaKiAuswahl(text, slots) {
  const r = parsePlanAnswer(text);
  if (!r.ok) return r;
  const frei = new Set(slots.map((s) => s.date));
  const items = r.items.filter((x) => typeof x.date === "string" && frei.has(x.date) && frei.delete(x.date));
  return { ok: true, items, verworfen: r.items.length - items.length };
}
async function instaKiSchreiben(ym = sm(), only = IK.letzte, T = S) {
  if (IK.busy) return { ok: false, error: "Die eigene KI schreibt bereits." };
  if (!(typeof kiReady === "function" && (await kiReady()))) return { ok: false, error: "Die eigene KI ist nicht eingeschaltet oder nicht erreichbar (Mehr › KI-Gegenstelle). Der Weg über „Auftrag kopieren“ funktioniert weiterhin." };
  const alle = only && only.length ? only : planSlots(ym, T);
  const slots = alle.slice(0, IK.maxBeitraege);
  if (!slots.length) return { ok: false, error: "Keine freien Termine in diesem Monat." };
  const msgs = instaKiNachrichten(slots, T, ym);
  if (!msgs) return { ok: false, error: "Der Auftrag ist für die eigene KI zu lang (Fakten oder Regeln über 7.600 Zeichen). Bitte „Auftrag kopieren“ verwenden." };
  IK.busy = true;
  try {
    const j = await kiCall("/v1/ki/chat", { messages: msgs, laenge: "lang" });
    const a = instaKiAuswahl(j && j.text, slots);
    if (!a.ok) return { ok: false, error: "Antwort der eigenen KI nicht verwendbar: " + a.error };
    const r = importPlan(JSON.stringify({ posts: a.items }), T, IK_QUELLE);
    if (!r.ok) return r;
    await instaOriginalMerken(r.added).catch(() => {});
    return { ...r, angefragt: slots.length, verworfen: a.verworfen, offen: Math.max(0, alle.length - slots.length) };
  } catch (e) {
    return { ok: false, error: "Eigene KI nicht verfügbar: " + ((e && e.message) || "unbekannter Fehler") + ". Der Weg über „Auftrag kopieren“ funktioniert weiterhin." };
  } finally {
    IK.busy = false;
  }
}
const instaKiMeldung = (r) =>
  `${r.added.length} von ${r.angefragt} Beiträgen von der eigenen KI als Entwurf angelegt${r.warned ? ` · ${r.warned} mit Prüfhinweis` : ""}${r.dupes ? ` · ${r.dupes} bereits vorhanden` : ""}${r.verworfen ? ` · ${r.verworfen} für andere Termine verworfen` : ""}${r.offen ? ` · noch ${r.offen} freie Termine` : ""}`;


/* ---------- ab 2.62: Bedarf selbst erkennen, Qualität messen, direkt mit Claude vergleichen ----------
   Selbstständig (Stufe 0 wie „studio.autoDraft“, eigene Aktion „studio.kiDraft“): Hat ein Veröffentlichungstag der nächsten IK_AUTO.vorlaufTage Tage noch
   keinen Beitrag, schreibt die eigene KI dafür höchstens einmal je Tag Entwürfe (höchstens IK.maxBeitraege Termine,
   ein KI-Aufruf). Ohne eingeschaltete KI, ohne vollständiges Markenprofil oder ohne Bedarf: kein Aufruf, kein Protokoll.
   Ergebnis sind ausschließlich Entwürfe – nichts wird freigegeben, veröffentlicht oder gesendet. */
// ab 2.63 (Auftrag 30.12.: Vergleich so früh wie möglich, Bewertungen bündeln): neue Probe, sobald alle bisherigen bewertet
// sind (höchstens eine je vergleichTage), bis vergleichZiel Urteile vorliegen – keine Woche Wartezeit mehr
const IK_AUTO = Object.freeze({ vorlaufTage: 10, vergleichTage: 1, vergleichMax: 2, vergleichZiel: 6 });
const ikMarkeBereit = (T = S) => !!(T.studio && T.studio.brand && T.studio.brand.region && T.studio.brand.colorsConfirmed);
function instaKiBedarf(T = S, heute = today()) {
  if (!ikMarkeBereit(T)) return [];
  const bis = addDays(heute, IK_AUTO.vorlaufTage);
  const M = [...new Set([heute.slice(0, 7), bis.slice(0, 7)])];
  return M.flatMap((ym) => planSlots(ym, T))
    .filter((s) => s.date >= heute && s.date <= bis)
    .sort((a, b) => a.date.localeCompare(b.date));
}
async function instaKiAuto(T = S, heute = today()) {
  const st = (await kvGet("insta-ki-auto")) || {};
  if (st.aus) return null; // vom Gründer im Studio ausgeschaltet
  if (st.tag === heute) return null; // höchstens ein Durchgang je Tag – auch nach einem Fehler
  const B = instaKiBedarf(T, heute);
  if (!B.length) return null;
  if (!(typeof kiReady === "function" && (await kiReady()))) return null;
  const ym = B[0].date.slice(0, 7);
  const slots = B.filter((x) => x.date.startsWith(ym)).slice(0, IK.maxBeitraege);
  await kvPut("insta-ki-auto", { ...st, tag: heute, at: Date.now(), angefragt: slots.length, angelegt: null, fehler: null });
  const r = await act("studio.kiDraft", "auto", async () => {
    const x = await instaKiSchreiben(ym, slots, T);
    return x.ok ? { ...x, detail: x.added.length + " von " + x.angefragt + " Terminen, " + x.warned + " mit Prüfhinweis" } : x;
  }).catch((e) => ({ ok: false, error: (e && e.message) || "Fehler" }));
  if (!r || !r.ok) {
    await kvPut("insta-ki-auto", { ...st, tag: heute, at: Date.now(), angefragt: slots.length, angelegt: 0, fehler: str((r && r.error) || "unbekannt", 120) });
    return r && r.refused ? null : "Eigene KI: Entwürfe nicht geschrieben (" + str((r && r.error) || "unbekannt", 80) + ")";
  }
  await kvPut("insta-ki-auto", { ...st, tag: heute, at: Date.now(), angefragt: r.angefragt, angelegt: r.added.length, hinweis: r.warned, fehler: null });
  return r.added.length ? pl(r.added.length, "Entwurf", "Entwürfe") + " der eigenen KI für freie Termine bis " + fmt(addDays(heute, IK_AUTO.vorlaufTage)) : null;
}

/* Nach dem Start im Hintergrund (verzögert den Start nicht): Bedarf prüfen, ggf. schreiben, danach höchstens eine
   Vergleichsprobe je Woche. Gespeichert wird nur, wenn tatsächlich Entwürfe entstanden sind. */
async function instaKiHintergrund(T = S) {
  const out = [];
  const a = await instaKiAuto(T).catch(() => null);
  if (a) out.push(a);
  if (/^\d/.test(a || "")) {
    await save();
    logEvent("info", "studio.eigeneKi.auto", a.split(" der eigenen KI")[0]); // ohne Inhalt
  }
  const v = await instaVergleichProbe(T).catch(() => null);
  if (v) out.push(v);
  await instaKiLaden().catch(() => {});
  return out;
}

/* Feste, nachvollziehbare Qualitätsbewertung eines Entwurfs (keine KI): Fakten, Platzhalter, Stil- und Markenhinweise
   der bestehenden Prüfungen (checkPost), Wiederholung gegenüber den letzten 60 Tagen und Eignung für das Format.
   Punkte: 100 − 25 je Faktenhinweis (höchstens 50) − 30 bei Platzhaltern − 8 je Stilhinweis (höchstens 40)
   − 20 bei Wiederholung − 15 je Formatmangel; mindestens 0. „nachbearbeitung“: vor einer Freigabe sicher nötig. */
const IK_WDH = 0.6;
function ikText(p) {
  return [p.title, p.hook, p.caption, ...(p.slides || []).map((s) => (typeof s === "string" ? s : [s.title, s.text].join(" "))), p.story, p.reel && p.reel.script].filter(Boolean).join(" ");
}
function instaQualitaet(p, T = S, heute = today()) {
  if (!p.warnings || !p.hints) checkPost(p, T);
  const fakten = (p.warnings || []).length;
  const stil = (p.hints || []).length;
  const platzhalter = (ikText(p).match(/\[BITTE ERGÄNZEN/g) || []).length;
  let wdh = 0;
  for (const q of T.studio.posts) {
    if (q === p || q.id === p.id || q.deleted || q.status === "abgelehnt" || (q.date || isoDay(q.createdAt || 0)) < addDays(heute, -60)) continue;
    wdh = Math.max(wdh, similar(ikText(p), ikText(q)));
  }
  const format = [];
  const sl = (p.slides || []).filter((s) => s && (s.title || s.text));
  if (p.type === "karussell" && sl.length < 3) format.push("Karussell mit weniger als 3 gefüllten Folien");
  if (p.type === "reel" && !(p.reel && p.reel.script)) format.push("Reel ohne Skript");
  if (p.type === "story" && !(p.story || sl.length)) format.push("Story ohne Text");
  if (p.type !== "story" && !String(p.caption || "").trim()) format.push("ohne Caption");
  const punkte = Math.max(0, 100 - Math.min(50, 25 * fakten) - (platzhalter ? 30 : 0) - Math.min(40, 8 * stil) - (wdh >= IK_WDH ? 20 : 0) - 15 * format.length);
  const gruende = [fakten ? pl(fakten, "Faktenhinweis", "Faktenhinweise") : "", platzhalter ? "Platzhalter zum Ergänzen" : "", stil >= 2 ? pl(stil, "Stilhinweis", "Stilhinweise") : "", wdh >= IK_WDH ? "ähnelt einem Beitrag der letzten 60 Tage" : "", ...format].filter(Boolean);
  return { punkte, fakten, stil, platzhalter, wiederholung: Math.round(wdh * 100), format, nachbearbeitung: !!(fakten || platzhalter || stil >= 2 || wdh >= IK_WDH || format.length), gruende };
}

/* Tatsächliche Nachbearbeitung messen: Beim Übernehmen eines KI-Entwurfs merkt sich das Gerät den Originaltext (nur lokal,
   wird nicht synchronisiert, höchstens 80 Einträge). Bei freigegebenen oder veröffentlichten Beiträgen zeigt der Anteil
   geänderter Wörter, wie viel du von Hand ändern musstest. */
const IK_ORIG_MAX = 80;
async function instaOriginalMerken(posts) {
  const L = (posts || []).filter((p) => p && p.id && ["eigene-ki", "ki-aufgabe", "ki"].includes(p.source));
  if (!L.length) return;
  const O = (await kvGet("insta-original")) || {};
  for (const p of L) O[p.id] = { src: p.source, t: str(ikText(p), 3000), at: Date.now() };
  const keys = Object.keys(O).sort((a, b) => O[b].at - O[a].at);
  for (const k of keys.slice(IK_ORIG_MAX)) delete O[k];
  await kvPut("insta-original", O);
}
function ikGeaendert(orig, jetzt) {
  const a = String(orig || "").toLowerCase().split(/[^a-zäöüß0-9]+/).filter(Boolean);
  const b = String(jetzt || "").toLowerCase().split(/[^a-zäöüß0-9]+/).filter(Boolean);
  if (!a.length && !b.length) return 0;
  const M = new Map();
  for (const w of a) M.set(w, (M.get(w) || 0) + 1);
  let gleich = 0;
  for (const w of b) if (M.get(w) > 0) M.set(w, M.get(w) - 1), gleich++;
  return Math.round((100 * (Math.max(a.length, b.length) - gleich)) / Math.max(a.length, b.length));
}
/* Vergleich nach Herkunft (8 Wochen): eigene KI (KI-Worker) getrennt von Regel-Entwürfen und der Claude-Aufgabe */
function instaQualitaetVergleich(T = S, orig = {}, heute = today()) {
  const seit = addDays(heute, -56);
  const P = livePosts(T).filter((p) => (p.date || isoDay(p.createdAt || 0)) >= seit);
  const G = { ki: "eigene-ki", regel: "regel", claude: "ki-aufgabe" };
  const out = {};
  for (const [g, src] of Object.entries(G)) {
    const Q = P.filter((p) => p.source === src);
    const B = Q.map((p) => instaQualitaet(p, T, heute));
    const n = Q.length;
    const avg = (f) => (n ? Math.round(B.reduce((s, b) => s + f(b), 0) / n) : null);
    const fertig = Q.filter((p) => ["freigegeben", "veroeffentlicht"].includes(p.status) && orig[p.id]);
    const ae = fertig.map((p) => ikGeaendert(orig[p.id].t, ikText(p)));
    out[g] = { n, punkte: avg((b) => b.punkte), nachbearbeitung: avg((b) => (b.nachbearbeitung ? 100 : 0)), faktenfrei: avg((b) => (b.fakten ? 0 : 100)), wiederholung: avg((b) => (b.wiederholung >= IK_WDH * 100 ? 100 : 0)), gemessen: ae.length, geaendert: ae.length ? Math.round(ae.reduce((s, x) => s + x, 0) / ae.length) : null };
  }
  const a = out.ki,
    c = out.claude;
  out.aussage = !a.n || !c.n ? "Noch kein Vergleich möglich (" + a.n + " Entwürfe der eigenen KI, " + c.n + " der Claude-Aufgabe in 8 Wochen)." : a.n < 4 || c.n < 4 ? "Erste Werte, noch nicht belastbar (je mindestens 4 Entwürfe nötig): eigene KI " + a.punkte + " Punkte, Claude " + c.punkte + " Punkte." : "Eigene KI " + a.punkte + " Punkte, Claude-Aufgabe " + c.punkte + " Punkte (feste Prüfregeln, " + a.n + " bzw. " + c.n + " Entwürfe)" + (a.punkte >= c.punkte - 5 ? " – annähernd gleichwertig oder besser." : " – Claude derzeit besser.");
  return out;
}

/* Direkter Vergleich ohne Wochen zu warten: Für bis zu IK_AUTO.vergleichMax Entwürfe der Claude-Aufgabe schreibt die
   eigene KI für denselben Termin eine Alternative. Sie wird NICHT als Beitrag angelegt, sondern nur zum Vergleich
   gespeichert (lokal). Du siehst beide Texte ohne Herkunft (A/B, zufällige Reihenfolge) und entscheidest, welcher besser
   ist; erst danach werden Herkunft und feste Punkte gezeigt. Höchstens ein KI-Aufruf je IK_AUTO.vergleichTage Tage und nur,
   wenn keine Probe mehr offen ist (ab 2.63). */
function instaVergleichKandidaten(T = S, heute = today()) {
  return livePosts(T)
    .filter((p) => p.source === "ki-aufgabe" && p.status === "entwurf" && p.date && p.date >= heute)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, IK_AUTO.vergleichMax);
}
async function instaVergleichProbe(T = S, heute = today(), zufall = Math.random) {
  const V = (await kvGet("insta-vergleich")) || { proben: [] };
  if ((V.proben || []).some((x) => !x.urteil)) return null; // erst die offenen Proben gebündelt bewerten
  if (instaVergleichStand(V).bewertet >= IK_AUTO.vergleichZiel) return null; // genug Urteile für eine belastbare Aussage
  if (V.letzte && V.letzte > addDays(heute, -IK_AUTO.vergleichTage)) return null;
  const K = instaVergleichKandidaten(T, heute).filter((p) => !V.proben.some((x) => x.postId === p.id));
  if (!K.length || !ikMarkeBereit(T)) return null;
  if (!(typeof kiReady === "function" && (await kiReady()))) return null;
  const ym = K[0].date.slice(0, 7);
  const slots = K.filter((p) => p.date.startsWith(ym)).map((p) => ({ date: p.date, time: p.time, pillar: p.pillar, type: p.type }));
  const msgs = instaKiNachrichten(slots, T, ym);
  V.letzte = heute;
  await kvPut("insta-vergleich", V);
  if (!msgs) return null;
  const r = await act("studio.kiVergleich", "auto", async () => {
    const j = await kiCall("/v1/ki/chat", { messages: msgs, laenge: "lang" });
    const a = instaKiAuswahl(j && j.text, slots);
    return a.ok ? { ok: true, a, detail: a.items.length + " Alternativen" } : { ok: false, error: a.error };
  }).catch((e) => ({ ok: false, error: (e && e.message) || "Fehler" }));
  if (!r || !r.ok) return null;
  const Tk = { ...T, studio: { ...T.studio, posts: [...T.studio.posts] } };
  for (const x of r.a.items) {
    const c = K.find((p) => p.date === x.date);
    if (!c) continue;
    const alt = makePost(x, IK_QUELLE, Tk); // nur zum Vergleich, wird nicht in T gespeichert
    const qa = instaQualitaet(alt, Tk, heute),
      qc = instaQualitaet(c, Tk, heute);
    V.proben.unshift({ id: uid(), postId: c.id, datum: c.date, at: Date.now(), eigeneZuerst: zufall() < 0.5, eigen: { text: str(ikText(alt), 3000), punkte: qa.punkte, gruende: qa.gruende }, claude: { text: str(ikText(c), 3000), punkte: qc.punkte, gruende: qc.gruende }, urteil: null });
  }
  V.proben = V.proben.slice(0, 20);
  await kvPut("insta-vergleich", V);
  return r.a.items.length ? pl(r.a.items.length, "Vergleichsprobe", "Vergleichsproben") + " eigene KI ↔ Claude bereit (Insta › Wochenarbeit)" : null;
}
/* Urteil des Gründers: "A", "B" oder "gleich" → gespeichert als "eigen", "claude" oder "gleich" */
async function instaVergleichUrteil(id, wahl) {
  const V = (await kvGet("insta-vergleich")) || { proben: [] };
  const p = V.proben.find((x) => x.id === id);
  if (!p || p.urteil || !["A", "B", "gleich"].includes(wahl)) return { ok: false, error: "Vergleich nicht offen" };
  p.urteil = wahl === "gleich" ? "gleich" : (wahl === "A") === p.eigeneZuerst ? "eigen" : "claude";
  p.urteilAm = Date.now();
  await kvPut("insta-vergleich", V);
  return { ok: true, urteil: p.urteil };
}
function instaVergleichStand(V) {
  const B = ((V && V.proben) || []).filter((p) => p.urteil);
  const n = (u) => B.filter((p) => p.urteil === u).length;
  const punkte = (k) => (B.length ? Math.round(B.reduce((s, p) => s + p[k].punkte, 0) / B.length) : null);
  return { bewertet: B.length, offen: ((V && V.proben) || []).filter((p) => !p.urteil).length, eigen: n("eigen"), claude: n("claude"), gleich: n("gleich"), punkteEigen: punkte("eigen"), punkteClaude: punkte("claude") };
}

/* ---------- Anzeige im Studio (synchron aus IK.stand, geladen mit instaKiLaden) ---------- */
async function instaKiLaden() {
  IK.stand = { auto: (await kvGet("insta-ki-auto")) || {}, vergleich: (await kvGet("insta-vergleich")) || { proben: [] }, orig: (await kvGet("insta-original")) || {} };
  return IK.stand;
}
const ikPre = (t) => `<div class="ikText">${esc(str(t, 1200))}</div>`;
function instaKiKarte(T = S) {
  const st = IK.stand || { auto: {}, vergleich: { proben: [] }, orig: {} };
  const a = st.auto || {};
  let B = [];
  try {
    B = instaKiBedarf(T);
  } catch (e) {}
  const lauf = a.tag ? "Letzter Durchgang " + fmt(a.tag) + ": " + (a.fehler ? "nicht geschrieben (" + a.fehler + ")" : a.angelegt != null ? pl(a.angelegt, "Entwurf", "Entwürfe") + " angelegt" + (a.hinweis ? ", " + a.hinweis + " mit Prüfhinweis" : "") : "läuft oder abgebrochen") : "Noch kein selbstständiger Durchgang.";
  const markeFehlt = !ikMarkeBereit(T);
  const Q = instaQualitaetVergleich(T, st.orig || {});
  const z = (g, name) => (Q[g].n ? `${name}: ${Q[g].punkte} Punkte · Nachbearbeitung nötig ${Q[g].nachbearbeitung} %${Q[g].gemessen ? ` · tatsächlich geändert ${Q[g].geaendert} % (${Q[g].gemessen} freigegeben)` : ""} (${Q[g].n})` : `${name}: keine Entwürfe`);
  const V = st.vergleich || { proben: [] };
  const vs = instaVergleichStand(V);
  const offenL = (V.proben || []).filter((p) => !p.urteil);
  const paar = (o) => {
    const ab = o.eigeneZuerst ? [o.eigen, o.claude] : [o.claude, o.eigen];
    return `<div class="ikPaar" data-ikp="${esc(o.id)}" style="margin-top:8px"><div class="mut">Termin ${esc(fmt(o.datum))} – welcher Text ist besser? Die Herkunft siehst du erst nach deinem Urteil.</div><details><summary>Text A</summary>${ikPre(ab[0].text)}</details><details><summary>Text B</summary>${ikPre(ab[1].text)}</details><div class="row" style="margin-top:6px"><button data-a="stIkUrteil" data-id="${esc(o.id)}" data-w="A">A besser</button><button data-a="stIkUrteil" data-id="${esc(o.id)}" data-w="B">B besser</button><button data-a="stIkUrteil" data-id="${esc(o.id)}" data-w="gleich">Gleich gut</button></div></div>`;
  };
  const fertig = vs.bewertet >= IK_AUTO.vergleichZiel;
  return `<h2>Eigene KI für Instagram</h2><div class="card" data-ik="auto"><div class="row sp"><b>Selbstständig schreiben</b><button data-a="stIkAuto">${a.aus ? "Einschalten" : "Ausschalten"}</button></div>
<div class="mut">${a.aus ? "Ausgeschaltet – die eigene KI schreibt nur, wenn du „Mit eigener KI schreiben“ wählst." : markeFehlt ? "Wartet auf das Markenprofil (Region und bestätigte Farben) – vorher schreibt die KI nichts selbstständig." : B.length ? pl(B.length, "freier Veröffentlichungstag", "freie Veröffentlichungstage") + " in den nächsten " + IK_AUTO.vorlaufTage + " Tagen – die KI schreibt höchstens einmal täglich bis zu " + IK.maxBeitraege + " Entwürfe (nur wenn die KI-Gegenstelle eingeschaltet ist)." : "Alle Veröffentlichungstage der nächsten " + IK_AUTO.vorlaufTage + " Tage sind belegt – kein Bedarf."} Nur Entwürfe, nichts wird freigegeben oder veröffentlicht.</div>
<div class="mut">${esc(lauf)}</div>
<div style="margin-top:8px"><b>Qualität nach Herkunft (feste Prüfregeln, 8 Wochen)</b><div class="mut">${esc(z("ki", "Eigene KI"))}<br>${esc(z("claude", "Claude-Aufgabe"))}<br>${esc(z("regel", "Regeln der App"))}<br>${esc(Q.aussage)}</div></div>
<div style="margin-top:8px" data-ik="vergleich"><b>Blindvergleich eigene KI ↔ Claude</b><div class="mut">${vs.bewertet ? `${vs.bewertet} bewertet: eigene KI besser ${vs.eigen}, Claude besser ${vs.claude}, gleich gut ${vs.gleich}` : "Noch kein Urteil."} Die eigene KI schreibt zu Claude-Entwürfen denselben Termin neu, sobald alle offenen Proben bewertet sind (höchstens einmal täglich, bis ${IK_AUTO.vergleichZiel} Urteile vorliegen); der Text wird nur hier gezeigt und nicht als Beitrag angelegt.</div>
${offenL.length > 1 ? `<div class="mut" style="margin-top:6px" data-ik="buendel"><b>${offenL.length} Vergleiche offen</b> – alle auf einmal bewerten; danach schreibt die eigene KI die nächsten Proben.</div>` : ""}${offenL.map(paar).join("")}${fertig ? `<div class="mut" style="margin-top:6px" data-ik="vergleichFertig">${vs.bewertet} Urteile liegen vor – der Vergleich ist abgeschlossen (keine weiteren Proben).</div>` : !offenL.length ? `<div class="mut" style="margin-top:6px">Noch ${IK_AUTO.vergleichZiel - vs.bewertet} Urteil(e) bis zur belastbaren Aussage; neue Proben entstehen automatisch zu Entwürfen der Claude-Aufgabe.</div>` : ""}</div></div>`;
}
async function instaKiSchalten() {
  const a = (await kvGet("insta-ki-auto")) || {};
  a.aus = !a.aus;
  await kvPut("insta-ki-auto", a);
  logEvent("info", "studio.eigeneKi.schalter", a.aus ? "aus" : "an");
  await instaKiLaden();
  return a.aus;
}

if (typeof module !== "undefined") module.exports = { IK, IK_QUELLE, IK_AUTO, instaKiLaden, instaKiKarte, instaKiSchalten, instaKiNachrichten, instaKiAuswahl, instaKiSchreiben, instaKiMeldung, instaKiBedarf, instaKiAuto, instaKiHintergrund, instaQualitaet, instaOriginalMerken, ikGeaendert, instaQualitaetVergleich, instaVergleichKandidaten, instaVergleichProbe, instaVergleichUrteil, instaVergleichStand };
