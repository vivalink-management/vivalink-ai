/* Technische Warteschlange für den geschützten Korrekturablauf (ab Agent 1.13.0) – standardmäßig AUS (korrekturAktiv).

   App → Agent:   POST /v1/agent/technik/melden   (Gerätezugang)  – nur technische Angaben einer Störung
   Ablauf → Agent: POST /v1/agent/technik/auftrag  (GitHub-OIDC)  – nächste offene Störung holen (wird „in Arbeit“)
                   POST /v1/agent/technik/ergebnis (GitHub-OIDC)  – Ergebnis melden (Entwurfs-PR, Vergleich, Zahlen)
   Der Ablauf hat KEINEN Gerätezugang und keinen Schlüssel: er weist sich mit einem kurzlebigen GitHub-Nachweis aus
   (server/oidc.mjs: dieses Repository, Zweig main, Datei ki-korrektur.yml, einmal verwendbar).
   Es werden nur technische Angaben gespeichert (Kennung, Fehlerkennung, Komponente, Version, kurze Beschreibung –
   geschwärzt); keine Unternehmensdaten. Grenzen: 20 Einträge, 5 Meldungen je Tag, 2 Versuche je Störung. */
import { pruefeOidc } from "./oidc.mjs";
import { messen, einmalig } from "./agent-messung.mjs";

export const TECHNIK = Object.freeze({ max: 20, meldungenJeTag: 5, versuche: 2, inArbeitMs: 2 * 3600e3, ttlMs: 30 * 864e5, aud: "vivalink-agent" });
export const TECHNIK_ERGEBNISSE = Object.freeze(["korrektur_bereit", "fehlgeschlagen", "unsicher", "keine_kandidaten", "ungueltig", "abgebrochen", "tests_nicht_ausfuehrbar", "probe"]);
const str = (s, n) => String(s == null ? "" : s).slice(0, n);
const tag = (t) => new Date(t).toISOString().slice(0, 10);
const LINK_RE = /^https:\/\/github\.com\/vivalink-management\/vivalink-ai\/(pull\/\d{1,7}|compare\/main\.\.\.ki\/korrektur-[a-z0-9-]{3,40}|actions\/runs\/\d{1,15})$/;

/* Schwärzung wie im Korrekturablauf (Kurzform): Zugangsdaten, E-Mail, Telefonnummern, lange Kennungen */
export function technikSchwaerzen(t) {
  return String(t || "")
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{16}|rk_(live|test)_[A-Za-z0-9]{10,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,})/g, "[***]")
    .replace(/\b((?:pass(?:wort|word)?|token|secret|api[_-]?key|schluessel)\s*[=:]\s*)["']?[^\s"',;]{4,}["']?/gi, "$1[***]")
    .replace(/[A-Za-z0-9._%+-]+@(?!example\.(com|org|invalid)\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[E-Mail]")
    .replace(/(\+|00)49[\s\d/-]{6,}\d/g, "[Telefon]")
    .replace(/\b[0-9a-f]{40,}\b/gi, "[Kennung]");
}
export function stoerungNormieren(o) {
  if (!o || typeof o !== "object") return null;
  const id = str(o.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "");
  const fk = str(o.fehlerkennung, 80);
  if (!/^[a-z0-9-]{3,40}$/.test(id) || !/^[\w:.\-/]{2,80}$/.test(fk)) return null;
  return { id, fehlerkennung: fk, komponente: str(o.komponente, 60).replace(/[^\w .:/-]/g, ""), version: str(o.version, 20).replace(/[^\w.-]/g, ""), titel: technikSchwaerzen(str(o.titel, 160)), beschreibung: technikSchwaerzen(str(o.beschreibung, 600)), erwartet: technikSchwaerzen(str(o.erwartet, 300)), tatsaechlich: technikSchwaerzen(str(o.tatsaechlich, 300)) };
}

async function liste(c) {
  return ((await c.store.getMeta("technik:liste", c.now)) || {}).v || [];
}
async function speichern(c, L) {
  await c.store.putMeta("technik:liste", L.slice(0, TECHNIK.max), c.now + TECHNIK.ttlMs);
}

/* App meldet eine Störung (nur wenn der Gründer korrekturAktiv eingeschaltet hat) */
export async function technikMelden(c, s, roh) {
  if (!s.korrekturAktiv) return { status: 423, body: { error: "Korrekturablauf nicht freigegeben" } };
  const st = stoerungNormieren(roh);
  if (!st) return { status: 400, body: { error: "Störung ungültig" } };
  const zk = "technik:meldungen:" + tag(c.now);
  const n = ((await c.store.getMeta(zk, c.now)) || { v: 0 }).v;
  const L = await liste(c);
  const offen = L.find((x) => x.stoerung.fehlerkennung === st.fehlerkennung && ["offen", "in_arbeit"].includes(x.status));
  if (offen) return { status: 200, body: { ok: true, doppelt: true, id: offen.id } };
  if (n >= TECHNIK.meldungenJeTag) return { status: 429, body: { error: "höchstens " + TECHNIK.meldungenJeTag + " Meldungen je Tag" } };
  const e = { id: st.id, stoerung: st, status: "offen", versuche: 0, at: c.now, aktualisiert: c.now, verlauf: [] };
  await speichern(c, [e, ...L.filter((x) => x.id !== st.id)]);
  await c.store.putMeta(zk, n + 1, c.now + 2 * 864e5);
  await c.protokoll({ art: "technik", was: "Störung für den Korrekturablauf vorgemerkt", ref: st.id, grund: st.fehlerkennung });
  return { status: 200, body: { ok: true, id: st.id } };
}

/* OIDC-Zugang des Ablaufs prüfen (Cache für Schlüssel und verbrauchte Kennungen im Agent-Speicher) */
export async function ablaufPruefen(c, auth, fetchFn) {
  const cache = { get: async (k) => ((await c.store.getMeta("t:" + k, c.now)) || {}).v || null, put: (k, v, ttl) => c.store.putMeta("t:" + k, v, c.now + ttl * 1000) };
  return pruefeOidc(auth, { aud: TECHNIK.aud, fetchFn, cache, now: c.now });
}

export async function technikAuftrag(c, s) {
  if (!s.korrekturAktiv) return { status: 423, body: { error: "Korrekturablauf nicht freigegeben" } };
  const L = await liste(c);
  const e = L.filter((x) => x.status === "offen" && x.versuche < TECHNIK.versuche).sort((a, b) => a.at - b.at)[0];
  if (!e) return { status: 200, body: { keine: true } };
  e.status = "in_arbeit";
  e.versuche++;
  e.aktualisiert = c.now;
  e.verlauf = [...e.verlauf, { at: c.now, was: "an den Korrekturablauf übergeben (Versuch " + e.versuche + ")" }].slice(-8);
  await speichern(c, L);
  return { status: 200, body: { id: e.id, stoerung: e.stoerung } };
}

const AUFTRAG_KENNUNG_RE = /^vp_[A-Za-z0-9_-]{1,77}$/;
export async function technikErgebnis(c, s, b, kit = {}) {
  const L = await liste(c);
  const ergebnis = TECHNIK_ERGEBNISSE.includes(b && b.ergebnis) ? b.ergebnis : null;
  if (!ergebnis) return { status: 400, body: { error: "Ergebnis ungültig" } };
  const zahl = (v, max) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Math.round(Number(v)))) : 0);
  const link = (u) => (u && LINK_RE.test(String(u)) ? String(u) : null);
  const r = { ergebnis, kiAufrufe: zahl(b.kiAufrufe, 10), neurons: zahl(b.neurons, 20000), dauerSek: zahl(b.dauerSek, 7200), pr: link(b.pr), vergleich: link(b.vergleich), lauf: link(b.lauf), at: c.now };
  const e = b.id ? L.find((x) => x.id === str(b.id, 40)) : null;
  // Verbrauch (echte Nutzung des kostenlosen Kontingents) – einmal je Lauf
  if (await einmalig(c, "technik:lauf:" + (r.lauf || r.at))) {
    if (r.neurons) await messen(c, "kiNeurons", r.neurons, "echt");
    if (r.dauerSek) await messen(c, "actionsSek", r.dauerSek, "echt");
    await messen(c, ergebnis === "korrektur_bereit" ? "korrekturBereit" : ergebnis === "probe" ? "korrekturProbe" : "korrekturFehl", 1, ergebnis === "probe" ? "routine" : "echt");
  }
  if (e) {
    e.status = ergebnis === "korrektur_bereit" ? "vorschlag" : e.versuche >= TECHNIK.versuche || ergebnis === "unsicher" ? "aufgegeben" : "offen";
    e.ergebnis = r;
    e.aktualisiert = c.now;
    e.verlauf = [...e.verlauf, { at: c.now, was: "Ergebnis: " + ergebnis }].slice(-8);
    await speichern(c, L);
  }
  await c.protokoll({ art: "technik", was: "Ergebnis des Korrekturablaufs: " + ergebnis, ref: e ? e.id : null, grund: r.pr || r.vergleich || "" });
  // ab 2.56: Ergebnis eines Entwicklungsauftrags aus der App (Kennung des Verbesserungspotenzials). Die App ordnet den
  // Hinweis über die Kennung in eckigen Klammern dem Potenzial zu (Stufe „getestet“ bzw. weiter offen) – nichts wird übernommen.
  const kennung = b && typeof b.kennung === "string" && AUFTRAG_KENNUNG_RE.test(b.kennung) ? b.kennung : null;
  if (kennung && kit.createItem) {
    const bereit = ergebnis === "korrektur_bereit";
    await kit.createItem(c, {
      area: "technik",
      titel: (bereit ? "Entwicklungsauftrag umgesetzt (Entwurf) " : "Entwicklungsauftrag ohne Lösung ") + "[" + kennung + "]",
      detail: bereit ? "Der eigene KI-Worker hat den Auftrag ohne Claude umgesetzt und alle verbindlichen Prüfungen bestanden. Entwurf: " + (r.pr || r.vergleich || "siehe Ablauf") + ". Zusammengeführt wird nur durch dich (Regelwerk main-schutz)." : "Kein sicherer Vorschlag (" + ergebnis + "). Die App bearbeitet das Verbesserungspotenzial weiter; Einzelheiten: " + (r.lauf || "Ablauf"),
      sev: 1,
      idem: "technik:auftrag:" + kennung + ":" + (r.lauf || r.at),
      action: { type: "hinweis" },
      quelle: "ki",
    });
    return { status: 200, body: { ok: true } };
  }
  // Gründer informieren: Vorschlag zur Prüfung (Zusammenführen nur durch ihn) bzw. aufgegeben
  if (kit.createItem && (ergebnis === "korrektur_bereit" || (e && e.status === "aufgegeben"))) {
    await kit.createItem(c, {
      area: "technik",
      titel: ergebnis === "korrektur_bereit" ? "KI-Korrekturvorschlag bereit: " + str(e ? e.stoerung.fehlerkennung : "Störung", 60) : "Korrekturablauf ohne Lösung: " + str(e.stoerung.fehlerkennung, 60),
      detail: ergebnis === "korrektur_bereit" ? "Der eigene KI-Worker hat ohne Claude eine Korrektur vorbereitet und getestet. Entwurf: " + (r.pr || r.vergleich || "siehe Ablauf") + ". Bitte prüfen; zusammengeführt wird nur durch dich (Regelwerk main-schutz)." : "Nach " + e.versuche + " Versuch(en) keine sichere Korrektur (" + ergebnis + "). Weitere Analyse durch Claude oder manuell nötig.",
      sev: 1,
      idem: "technik:" + (e ? e.id : r.lauf || r.at) + ":" + ergebnis,
      action: { type: "hinweis" },
      quelle: "ki",
    });
  }
  return { status: 200, body: { ok: true } };
}

/* Wartung: hängende Einträge zurücksetzen bzw. aufgeben */
export async function technikAufraeumen(c) {
  const L = await liste(c);
  let zurueck = 0,
    aufgegeben = 0;
  for (const e of L) {
    if (e.status !== "in_arbeit" || c.now - e.aktualisiert < TECHNIK.inArbeitMs) continue;
    if (e.versuche < TECHNIK.versuche) (e.status = "offen"), zurueck++;
    else (e.status = "aufgegeben"), aufgegeben++;
    e.aktualisiert = c.now;
    e.verlauf = [...e.verlauf, { at: c.now, was: "ohne Rückmeldung des Ablaufs – " + e.status }].slice(-8);
  }
  if (zurueck || aufgegeben) await speichern(c, L);
  return { zurueck, aufgegeben };
}

export async function technikUebersicht(c, s) {
  const L = await liste(c);
  return { aktiv: !!s.korrekturAktiv, eintraege: L.map((e) => ({ id: e.id, fehlerkennung: e.stoerung.fehlerkennung, titel: e.stoerung.titel, status: e.status, versuche: e.versuche, at: e.at, ergebnis: e.ergebnis ? { ergebnis: e.ergebnis.ergebnis, pr: e.ergebnis.pr, vergleich: e.ergebnis.vergleich } : null })) };
}
