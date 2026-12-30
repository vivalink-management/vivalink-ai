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
    return { ...r, angefragt: slots.length, verworfen: a.verworfen, offen: Math.max(0, alle.length - slots.length) };
  } catch (e) {
    return { ok: false, error: "Eigene KI nicht verfügbar: " + ((e && e.message) || "unbekannter Fehler") + ". Der Weg über „Auftrag kopieren“ funktioniert weiterhin." };
  } finally {
    IK.busy = false;
  }
}
const instaKiMeldung = (r) =>
  `${r.added.length} von ${r.angefragt} Beiträgen von der eigenen KI als Entwurf angelegt${r.warned ? ` · ${r.warned} mit Prüfhinweis` : ""}${r.dupes ? ` · ${r.dupes} bereits vorhanden` : ""}${r.verworfen ? ` · ${r.verworfen} für andere Termine verworfen` : ""}${r.offen ? ` · noch ${r.offen} freie Termine` : ""}`;

if (typeof module !== "undefined") module.exports = { IK, IK_QUELLE, instaKiNachrichten, instaKiAuswahl, instaKiSchreiben, instaKiMeldung };
