// ab Agent 1.6.0: Speicher der gemeinsamen Auftragswarteschlange (eigene Tabelle in der D1-Datenbank des Agenten).
// Ein Auftrag ist die gemeinsame Arbeitseinheit von Agent, KI-Worker, App und Claude (Modell: server/agent-auftrag.mjs).
// Schutz auf Datenbankebene:
// - Doppelte Aufträge: eindeutiger Schlüssel unter allen nicht abgeschlossenen Aufträgen (Teilindex).
// - Konkurrierende Ausführung: jeder Statuswechsel nur aus dem erwarteten Status UND der erwarteten Version (ver);
//   „in Bearbeitung“ trägt einen Besitzer und eine Ablaufzeit (Lease) – nur der Besitzer kann das Ergebnis melden.
// - Wiederaufnahme: abgelaufene Leases werden vom Kreislauf erkannt und kontrolliert zurückgesetzt (mit Versuchszähler).
// Gespeichert werden nur Auftragsdaten des Agenten – nie Inhalte des Ende-zu-Ende verschlüsselten Tresors.
export const AUFTRAG_SQL = [
  "CREATE TABLE IF NOT EXISTS ag_auftraege (id TEXT PRIMARY KEY, schluessel TEXT NOT NULL, status TEXT NOT NULL, ausfuehrer TEXT NOT NULL, prio INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, ver INTEGER NOT NULL DEFAULT 1, besitzer TEXT, lease_bis INTEGER, data TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS ag_auftraege_status ON ag_auftraege (status, ausfuehrer, prio)",
  "CREATE UNIQUE INDEX IF NOT EXISTS ag_auftraege_offen ON ag_auftraege (schluessel) WHERE status NOT IN ('erfolgreich','fehlgeschlagen','abgebrochen','nicht_mehr_noetig')",
];
const SPALTEN = ["id", "schluessel", "status", "ausfuehrer", "prio", "created", "updated", "ver", "besitzer", "lease_bis"];

export function auftragStore(db) {
  let ready = null;
  const init = () => (ready = ready || (async () => { for (const s of AUFTRAG_SQL) await db.prepare(s).run(); })());
  const row = (r) => (r ? { ...JSON.parse(r.data), id: r.id, schluessel: r.schluessel, status: r.status, ausfuehrer: r.ausfuehrer, prio: r.prio, created: r.created, updated: r.updated, ver: r.ver, besitzer: r.besitzer || null, lease_bis: r.lease_bis || null } : null);
  const daten = (a) => {
    const d = { ...a };
    for (const k of SPALTEN) delete d[k];
    delete d.statusVorher;
    return JSON.stringify(d);
  };
  return {
    async add(a) {
      await init();
      try {
        const r = await db
          .prepare("INSERT INTO ag_auftraege (id, schluessel, status, ausfuehrer, prio, created, updated, ver, besitzer, lease_bis, data) VALUES (?, ?, ?, ?, ?, ?, ?, 1, NULL, NULL, ?)")
          .bind(a.id, a.schluessel, a.status, a.ausfuehrer, a.prio, a.created, a.updated, daten(a))
          .run();
        return !!(r && r.meta && r.meta.changes === 1);
      } catch (e) {
        if (/UNIQUE|constraint/i.test(String(e && e.message))) return false;
        throw e;
      }
    },
    async get(id) {
      await init();
      return row(await db.prepare("SELECT * FROM ag_auftraege WHERE id = ?").bind(String(id)).first());
    },
    async offen(schluessel) {
      await init();
      return row(await db.prepare("SELECT * FROM ag_auftraege WHERE schluessel = ? AND status NOT IN ('erfolgreich','fehlgeschlagen','abgebrochen','nicht_mehr_noetig')").bind(schluessel).first());
    },
    /* Statuswechsel nur aus erwartetem Status und erwarteter Version (optimistische Sperre) */
    async setze(a, nach, now, { besitzer = a.besitzer || null, lease_bis = a.lease_bis || null } = {}) {
      await init();
      const r = await db
        .prepare("UPDATE ag_auftraege SET status = ?, prio = ?, updated = ?, ver = ver + 1, besitzer = ?, lease_bis = ?, data = ?, ausfuehrer = ? WHERE id = ? AND status = ? AND ver = ?")
        .bind(nach, a.prio, now, besitzer, lease_bis, daten(a), a.ausfuehrer, a.id, a.statusVorher || a.status, a.ver)
        .run();
      return !!(r && r.meta && r.meta.changes === 1);
    },
    async liste({ status = null, ausfuehrer = null, limit = 50, seit = 0 } = {}) {
      await init();
      const w = [],
        b = [];
      if (status) (w.push("status IN (" + status.map(() => "?").join(",") + ")"), b.push(...status));
      if (ausfuehrer) (w.push("ausfuehrer = ?"), b.push(ausfuehrer));
      if (seit) (w.push("updated >= ?"), b.push(seit));
      const q = "SELECT * FROM ag_auftraege" + (w.length ? " WHERE " + w.join(" AND ") : "") + " ORDER BY prio DESC, created ASC LIMIT ?";
      const r = await db.prepare(q).bind(...b, Math.min(200, limit)).all();
      return (r.results || []).map(row);
    },
    async zaehlen() {
      await init();
      const r = await db.prepare("SELECT status, ausfuehrer, COUNT(*) AS n FROM ag_auftraege GROUP BY status, ausfuehrer").all();
      return r.results || [];
    },
    /* Aufbewahrung: abgeschlossene Aufträge 90 Tage */
    async aufraeumen(now) {
      await init();
      await db.prepare("DELETE FROM ag_auftraege WHERE status IN ('erfolgreich','fehlgeschlagen','abgebrochen','nicht_mehr_noetig') AND updated < ?").bind(now - 90 * 864e5).run();
    },
  };
}

/* Postfach der geplanten Claude-Aufgaben NUR LESEND und nur das Ergebnisfach „in“ des vom Gründer gekoppelten
   Postfachs (Schlüssel aus der App; das Postfach-Token selbst kennt der Agent nicht). Dient ausschließlich als Nachweis,
   dass eine Anfrage von der Claude-Aufgabe mit dem Postfach-Token stammt (Einmal-Kennung im Fach „in“). */
export const readOnlyPostfach = (db) => ({
  async getIn(k40, now = Date.now()) {
    if (!/^[0-9a-f]{40}$/.test(String(k40 || ""))) return null;
    const r = await db.prepare("SELECT v, exp FROM kv WHERE k = ?").bind("t:" + k40 + ":in").first();
    if (!r || (r.exp && r.exp <= now)) return null;
    try {
      return JSON.parse(r.v);
    } catch {
      return null;
    }
  },
});
