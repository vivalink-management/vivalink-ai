/* Zweitbewertung eines KI-Vorschlags (ab 2.55) – ENTWICKELT UND GETESTET, NICHT AKTIVIERT.
   Eine zweite KI-Anfrage liest den fertigen, bereits geprüften Vorschlag und nennt Bedenken (fehlende Randfälle, unbeabsichtigte
   Änderungen, Widerspruch zwischen Test und Verhalten). Sie ist ausschließlich BERATEND:
   - Eine positive Zweitbewertung überschreibt NIE eine gescheiterte verbindliche Prüfung (Pflichtschritte, Gegentest, Abnahmetest).
   - Bedenken stufen einen bestandenen Vorschlag nicht automatisch hoch oder runter, sondern werden im Entwurf ausgewiesen;
     nur der Gründer entscheidet.
   - Sie läuft nur, wenn im kostenlosen Tageskontingent danach noch mindestens ein Aufruf frei bleibt (kein bezahltes Kontingent).
   - Empfänger ist derselbe KI-Worker wie beim Vorschlag (kein neuer Datenempfänger); Text wird vorher geschwärzt.
   Ob sie in der Praxis zusätzliche Fehler findet, ist NICHT belegt – dafür fehlen echte Läufe. */

import { schwaerzen as schwaerzenText } from "./ki-analyse.mjs";

export const ZWEIT_MAX_PUNKTE = 5;
const geschwaerzt = (s) => schwaerzenText(s).text;

/* Darf eine Zweitbewertung laufen? Nur nach bestandener Pflichtprüfung (sonst ist das Urteil ohnehin „nicht bereit“) und nur mit
   Reserve im Tageskontingent. */
export function zweitbewertungErlaubt({ pflichtOk, kiHeute, kiGrenzeTag, reserve = 1 }) {
  if (!pflichtOk) return { ok: false, grund: "verbindliche Prüfung nicht bestanden – Zweitbewertung entfällt (sie könnte das Urteil nicht ändern)" };
  if (!Number.isFinite(kiHeute) || !Number.isFinite(kiGrenzeTag)) return { ok: false, grund: "Tageskontingent unbekannt" };
  if (kiHeute + 1 + reserve > kiGrenzeTag) return { ok: false, grund: "kostenloses Tageskontingent reicht nicht (" + kiHeute + "/" + kiGrenzeTag + ")" };
  return { ok: true, grund: "" };
}

/* Anfrage an die KI: nur der Vorschlag (Diff), die Anforderung und die Schrittnamen – keine Testausgaben, keine Geheimnisse. */
export function zweitAnfrage({ diff, anforderung = "", kriterien = [], schritte = [], schwaerzen = geschwaerzt }) {
  const system =
    "Du prüfst einen Code-Änderungsvorschlag kritisch als zweite Meinung. Du schreibst KEINEN Code und schlägst keine Lösung vor. " +
    'Antworte nur mit JSON: {"urteil":"passt"|"bedenken","punkte":[{"art":"randfall"|"unbeabsichtigt"|"testwiderspruch"|"unvollstaendig"|"sonstiges","text":"…"}]}. ' +
    "Höchstens " + ZWEIT_MAX_PUNKTE + " Punkte, jeder höchstens 200 Zeichen. Nenne nur Bedenken, die sich aus dem Diff belegen lassen.";
  const user = JSON.stringify({
    anforderung: schwaerzen(String(anforderung).slice(0, 600)),
    abnahmekriterien: (Array.isArray(kriterien) ? kriterien : []).slice(0, 8).map((k) => schwaerzen(String(k).slice(0, 300))),
    bestandenePruefungen: (Array.isArray(schritte) ? schritte : []).filter((s) => s && s[1]).map((s) => String(s[0]).slice(0, 120)),
    vorschlag: schwaerzen(String(diff || "").slice(0, 12000)),
  });
  return { system, user };
}

const ARTEN = new Set(["randfall", "unbeabsichtigt", "testwiderspruch", "unvollstaendig", "sonstiges"]);
/* Strenges Lesen der Antwort. Alles Unlesbare gilt als „keine verwertbare Zweitbewertung“ – nie als „passt“. */
export function zweitAntwortLesen(text) {
  let j = null;
  try {
    const s = String(text || "");
    const a = s.indexOf("{"),
      b = s.lastIndexOf("}");
    if (a >= 0 && b > a) j = JSON.parse(s.slice(a, b + 1));
  } catch {
    j = null;
  }
  if (!j || (j.urteil !== "passt" && j.urteil !== "bedenken")) return { gueltig: false, urteil: null, punkte: [] };
  const punkte = (Array.isArray(j.punkte) ? j.punkte : [])
    .filter((p) => p && typeof p.text === "string" && p.text.trim())
    .slice(0, ZWEIT_MAX_PUNKTE)
    .map((p) => ({ art: ARTEN.has(p.art) ? p.art : "sonstiges", text: p.text.trim().slice(0, 200) }));
  // „passt“ mit Bedenken ist widersprüchlich → als Bedenken werten
  const urteil = punkte.length ? "bedenken" : j.urteil;
  return { gueltig: true, urteil, punkte };
}

/* Zusammenführen: Das verbindliche Ergebnis bestimmt IMMER ok. Die Zweitbewertung liefert nur Hinweise. */
export function zweitZusammenfuehren(pflicht, zweit) {
  const ok = !!(pflicht && pflicht.ok);
  const z = zweit && zweit.gueltig ? zweit : { gueltig: false, urteil: null, punkte: [] };
  let hinweis;
  if (!ok) hinweis = "verbindliche Prüfung nicht bestanden – Zweitbewertung ohne Einfluss";
  else if (!z.gueltig) hinweis = "keine verwertbare Zweitbewertung";
  else if (z.urteil === "bedenken") hinweis = z.punkte.length + " Bedenken der Zweitbewertung – bitte vor der Freigabe ansehen";
  else hinweis = "Zweitbewertung ohne Bedenken (beratend, ersetzt keine Prüfung)";
  return { ok, zweit: z, hinweis, beratend: true };
}

/* ---------- ab 2.56: isolierter Vergleich (Ablauf ki-korrektur, modus=zweitvergleich) ----------
   Ziel: belegen, ob die Zweitbewertung einen MEHRWERT hat – nicht, sie einzuschalten. Bewertet werden nur bekannte, bereits
   unabhängig beurteilte KI-Pull-Requests (scripts/ki-uebung/zweitvergleich.json): der letzte Commit (Änderung der KI), nie
   der künstliche Übungsfehler. Die KI erhält weder das erwartete Urteil noch den Befund. Ein Aufruf je Fall, nur solange im
   kostenlosen Tageskontingent danach noch ein Aufruf frei bleibt. Ergebnis: Tabelle Urteil ↔ Erwartung; nichts wird
   geändert, nichts zusammengeführt, kein Pull Request angelegt. */
export function zweitVergleichAuswerten(faelle) {
  const L = (faelle || []).filter((f) => f && f.ergebnis);
  const gueltig = L.filter((f) => f.ergebnis.gueltig);
  const treffer = gueltig.filter((f) => f.ergebnis.urteil === f.erwartet);
  const erkannt = gueltig.filter((f) => f.erwartet === "bedenken" && f.ergebnis.urteil === "bedenken").length;
  const fehlalarm = gueltig.filter((f) => f.erwartet === "passt" && f.ergebnis.urteil === "bedenken").length;
  const verfehlt = gueltig.filter((f) => f.erwartet === "bedenken" && f.ergebnis.urteil === "passt").length;
  const n = L.length;
  // Mehrwert nur, wenn ein echter Mangel erkannt wurde und Fehlalarme nicht überwiegen – sonst „nicht belegt“
  const urteil = !n ? "nicht ausgeführt" : gueltig.length < n ? "nicht belegt (unlesbare Antworten)" : erkannt > 0 && fehlalarm <= erkannt ? "Mehrwert in diesem Vergleich belegt (klein, " + n + " Fälle)" : erkannt === 0 && verfehlt > 0 ? "kein Mehrwert: bekannter Mangel nicht erkannt" : "kein Mehrwert belegt";
  return { n, gueltig: gueltig.length, treffer: treffer.length, erkannt, fehlalarm, verfehlt, urteil };
}
export function zweitVergleichText(faelle, A) {
  const z = ["## Zweitbewertung – isolierter Vergleich (beratend, ohne Einfluss auf Prüfungen)", "", "| PR | erwartet | Urteil der Zweitbewertung | Punkte |", "|---|---|---|---|"];
  for (const f of faelle) z.push("| #" + f.pr + " | " + f.erwartet + " | " + (f.ergebnis ? (f.ergebnis.gueltig ? f.ergebnis.urteil : "unlesbar") : "nicht ausgeführt: " + (f.grund || "")) + " | " + (f.ergebnis && f.ergebnis.punkte ? f.ergebnis.punkte.map((p) => p.art + ": " + p.text.replace(/\|/g, "/")).join("<br>") : "") + " |");
  z.push("", "Treffer " + A.treffer + "/" + A.n + " · erkannte Mängel " + A.erkannt + " · Fehlalarme " + A.fehlalarm + " · verfehlt " + A.verfehlt + " → **" + A.urteil + "**");
  return z.join("\n");
}
/* Diff eines Commits aus der GitHub-Antwort (files[].patch) im üblichen Format */
export function commitDiff(j) {
  return (j && Array.isArray(j.files) ? j.files : []).filter((f) => typeof f.patch === "string").map((f) => "--- a/" + f.filename + "\n+++ b/" + f.filename + "\n" + f.patch + "\n").join("");
}
export async function zweitVergleich({ faelle, ki, api, status }) {
  const R = [];
  let heute = status && Number.isFinite(status.aufrufe) ? status.aufrufe : NaN;
  const grenze = status && Number.isFinite(status.grenze) ? status.grenze : NaN;
  for (const f of faelle) {
    const e = { ...f };
    R.push(e);
    const erl = zweitbewertungErlaubt({ pflichtOk: true, kiHeute: heute, kiGrenzeTag: grenze });
    if (!erl.ok) {
      e.grund = erl.grund;
      continue;
    }
    const c = await api("GET", "/pulls/" + f.pr + "/commits?per_page=50");
    const letzter = c.ok && Array.isArray(c.j) && c.j.length ? c.j[c.j.length - 1].sha : null;
    const d = letzter ? await api("GET", "/commits/" + letzter) : { ok: false };
    const diff = d.ok ? commitDiff(d.j) : "";
    if (!diff) {
      e.grund = "Commit nicht lesbar";
      continue;
    }
    const q = zweitAnfrage({ diff, anforderung: "Korrektur einer gemeldeten Störung (Übung " + f.uebung + ")", schritte: [["Bestehende Tests", true]] });
    const a = await ki([
      { role: "system", content: q.system },
      { role: "user", content: q.user },
    ]);
    heute += 1;
    e.ergebnis = a.ok ? zweitAntwortLesen(a.text) : { gueltig: false, urteil: null, punkte: [] };
    e.neurons = a.neurons || 0;
    if (!a.ok) e.grund = a.fehler || "KI nicht erreichbar";
  }
  return R;
}
