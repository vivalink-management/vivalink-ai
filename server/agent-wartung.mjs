/* Serverseitige Wartung und Reparaturen (ab Agent 1.13.0) – wirken auch, wenn alle Geräte ausgeschaltet sind.

   Grundsätze: Nur Daten des Agenten selbst (Aufgabenstände, Aufträge, technische Warteschlange). KEIN Zugriff auf
   verschlüsselte Unternehmensdaten – der Server hat keinen Schlüssel dafür und bekommt keinen (Ende-zu-Ende-Verschlüsselung
   bleibt unverändert). Jede Reparatur ist begrenzt (einmal je 24 h je Gegenstand), wird protokolliert und ihre Wirkung
   wird beim nächsten Lauf geprüft und nur dann als „wirksam“ gezählt.

   Reparaturen:
   1. Angehaltene Aufgabe mit vorübergehender Fehlerart (z. B. Netz, Zeitüberschreitung) → einmal je 24 h wieder freigeben;
      Wirkung = nächster Lauf erfolgreich.
   2. Claude-Auftrag 72 h nicht angenommen → mit Begründung beenden statt endlos zu warten (der übergeordnete Auftrag
      läuft ohne ihn weiter). Zählt NICHT als Reparatur, sondern als „hängender Auftrag beendet“.
   3. Technische Warteschlange: „in Arbeit“ ohne Rückmeldung > 2 h → zurück auf „offen“ (höchstens 2 Versuche), sonst
      „aufgegeben“ (siehe agent-technik.mjs).
   4. Erinnerung an ablaufende Zugangsdaten (nur Datum, z. B. Bereitstellungstoken des KI-Workers) 30 Tage vorher –
      erneuert wird nur vom Gründer. */
import { messen, einmalig } from "./agent-messung.mjs";

export const WARTUNG = Object.freeze({ abstandMs: 60 * 60e3, wiederaufnahmeAbstandMs: 24 * 3600e3, claudeAnnahmeMs: 72 * 3600e3, erinnerungTage: 30 });
const str = (s, n) => String(s == null ? "" : s).slice(0, n);

export async function wartung(c, kit) {
  const letzte = ((await c.store.getMeta("wartung:letzter", c.now)) || {}).v;
  if (letzte && c.now - letzte.at < WARTUNG.abstandMs) return { uebersprungen: true };
  const R = { wiederaufgenommen: [], wirksam: [], unwirksam: [], claudeBeendet: 0, technik: null, erinnerung: null };
  const altArt = c.messArt;
  c.messArt = "echt";
  try {
    // 1. Aufgaben: Wirkung früherer Wiederaufnahmen prüfen, dann neue
    for (const name of kit.jobs) {
      const k = "job:" + name;
      const js = ((await c.store.getMeta(k)) || {}).v;
      if (!js) continue;
      const w = js.wiederaufnahme;
      if (w && !w.geprueft && js.last && js.last > w.at) {
        const ok = !js.pausiert && !js.fails;
        await c.store.putMeta(k, { ...js, wiederaufnahme: { ...w, geprueft: c.now, wirksam: ok } });
        if (ok && (await einmalig(c, "reparatur:job:" + name + ":" + w.at))) await messen(c, "serverReparaturWirksam");
        (ok ? R.wirksam : R.unwirksam).push(name);
        await c.protokoll({ art: "wartung", was: "Wirkung der Wiederaufnahme: " + name, ergebnis: ok ? "wirksam" : "unwirksam" });
        continue;
      }
      if (js.pausiert && js.fehlerArt === "voruebergehend" && !js.gesperrt && (!w || c.now - w.at >= WARTUNG.wiederaufnahmeAbstandMs)) {
        await c.store.putMeta(k, { ...js, pausiert: false, fails: Math.max(0, (kit.pauseNach || 5) - 2), naechster: null, wiederaufnahme: { at: c.now, n: ((w && w.n) || 0) + 1 } });
        await messen(c, "serverReparatur");
        R.wiederaufgenommen.push(name);
        await c.protokoll({ art: "wartung", was: "Aufgabe nach vorübergehendem Fehler wieder freigegeben: " + name, grund: str(js.fehler, 120) });
      }
    }
    // 2. Claude-Aufträge ohne Annahme
    if (c.auftraege && kit.wechsel) {
      const L = await c.auftraege.liste({ status: ["wartet_ausfuehrung"], ausfuehrer: "claude", limit: 20 });
      for (const a of L) {
        const seit = (a.claude && (a.claude.erstellt || a.created)) || a.created;
        if (a.claude && a.claude.angenommen) continue;
        if (c.now - seit < WARTUNG.claudeAnnahmeMs) continue;
        const grund = "72 Stunden nicht von Claude angenommen – beendet, damit nichts endlos wartet (" + (a.claude && a.claude.uebermittelt ? "abgerufen, aber nicht angenommen" : "nie abgerufen: geplante Claude-Aufgabe nicht aktiv oder ohne Repository-Zugriff") + ")";
        const r = await kit.wechsel(c, a, "abgebrochen", {}, { grund });
        if (r) {
          R.claudeBeendet++;
          await messen(c, "claudeNichtAngenommen", 1, a.typ === "integrationstest" ? "simuliert" : "echt");
        }
      }
    }
    // 3. Technische Warteschlange
    if (kit.technikAufraeumen) R.technik = await kit.technikAufraeumen(c);
    // 4. Erinnerung an ablaufende Zugangsdaten (nur Datum aus der Konfiguration, kein Geheimnis)
    const ab = String((c.env || {}).KI_TOKEN_ABLAUF || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(ab) && kit.createItem) {
      const tage = Math.floor((Date.parse(ab + "T00:00:00Z") - c.now) / 864e5);
      if (tage <= WARTUNG.erinnerungTage) {
        const it = await kit.createItem(c, { area: "technik", titel: tage < 0 ? "Bereitstellungstoken des KI-Workers ist abgelaufen" : "Bereitstellungstoken des KI-Workers läuft in " + tage + " Tagen ab", detail: "Ablaufdatum " + ab + ". Ohne gültiges Token sind keine neuen Versionen des KI-Workers bereitstellbar (der laufende Worker arbeitet weiter). Erneuern kann nur der Gründer: Cloudflare → API-Token mit denselben eingeschränkten Rechten (nur vivalink-ki), danach das Environment-Secret CLOUDFLARE_KI_API_TOKEN ersetzen und das Datum KI_TOKEN_ABLAUF anpassen.", sev: tage < 7 ? 2 : 1, idem: "wartung:ki_token:" + ab, action: { type: "hinweis" } });
        R.erinnerung = it && it.ok ? tage : null;
      }
    }
    await c.store.putMeta("wartung:letzter", { at: c.now, ...R }, c.now + 30 * 864e5);
    return R;
  } finally {
    c.messArt = altArt;
  }
}
