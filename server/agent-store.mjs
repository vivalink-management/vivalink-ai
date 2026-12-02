// Speicher des Hintergrund-Agenten „vivalink-agent“ (eigene Cloudflare-D1-Datenbank, kostenloser Tarif).
// Getrennt von der Synchronisierung: Hier liegen nur Agent-Einstellungen, Vorgänge der Freigabe-Warteschlange, das
// Aktions- und Entscheidungsprotokoll und Zähler. Die Ende-zu-Ende verschlüsselten Unternehmensdaten (Tresor) bleiben
// unlesbar und werden hier nie gespeichert. Läuft in Tests über SQLite (tests/sqlite-d1.mjs, mit den D1-Grenzen).
export const AGENT_SQL = [
  "CREATE TABLE IF NOT EXISTS ag_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL, ver INTEGER NOT NULL DEFAULT 0, exp INTEGER)",
  "CREATE TABLE IF NOT EXISTS ag_items (id TEXT PRIMARY KEY, idem TEXT NOT NULL, area TEXT NOT NULL, status TEXT NOT NULL, prio INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, data TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS ag_items_status ON ag_items (status, prio)",
  "CREATE UNIQUE INDEX IF NOT EXISTS ag_items_idem_open ON ag_items (idem) WHERE status IN ('offen','freigegeben')",
  "CREATE TABLE IF NOT EXISTS ag_log (n INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, data TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS ag_log_at ON ag_log (at)",
];

export function agentStore(db) {
  let ready = null;
  const init = () => (ready = ready || (async () => { for (const s of AGENT_SQL) await db.prepare(s).run(); })());
  const row = (r) => (r ? { ...JSON.parse(r.data), id: r.id, idem: r.idem, area: r.area, status: r.status, prio: r.prio, created: r.created, updated: r.updated } : null);
  return {
    /* Schlüssel/Wert mit Versionsnummer (Einstellungen, Zustand der Aufgaben, Tageszähler, Sperre) */
    async getMeta(k, now = Date.now()) {
      await init();
      const r = await db.prepare("SELECT v, ver, exp FROM ag_meta WHERE k = ?").bind(k).first();
      if (!r || (r.exp && r.exp <= now)) return null;
      return { v: JSON.parse(r.v), ver: r.ver };
    },
    async putMeta(k, v, exp = null) {
      await init();
      await db.prepare("INSERT INTO ag_meta (k, v, ver, exp) VALUES (?, ?, 1, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, ver = ag_meta.ver + 1, exp = excluded.exp").bind(k, JSON.stringify(v), exp).run();
    },
    /* Nur schreiben, wenn die Version noch „expected“ ist (0 = neu) – verhindert verlorene Änderungen zweier Geräte */
    async casMeta(k, v, expected, exp = null, now = Date.now()) {
      await init();
      if (expected === 0) await db.prepare("DELETE FROM ag_meta WHERE k = ? AND exp IS NOT NULL AND exp <= ?").bind(k, now).run(); // abgelaufen = nicht vorhanden
      const r =
        expected === 0
          ? await db.prepare("INSERT INTO ag_meta (k, v, ver, exp) VALUES (?, ?, 1, ?) ON CONFLICT(k) DO NOTHING").bind(k, JSON.stringify(v), exp).run()
          : await db.prepare("UPDATE ag_meta SET v = ?, ver = ver + 1, exp = ? WHERE k = ? AND ver = ?").bind(JSON.stringify(v), exp, k, expected).run();
      return !!(r && r.meta && r.meta.changes === 1);
    },
    /* Sperre mit Ablauf: verhindert gleichzeitige bzw. überlappende Läufe (zeitgesteuert und manuell) */
    async lock(name, owner, ttlMs, now = Date.now()) {
      await init();
      const k = "lock:" + name;
      await db.prepare("DELETE FROM ag_meta WHERE k = ? AND exp IS NOT NULL AND exp <= ?").bind(k, now).run();
      const r = await db.prepare("INSERT INTO ag_meta (k, v, ver, exp) VALUES (?, ?, 1, ?) ON CONFLICT(k) DO NOTHING").bind(k, JSON.stringify(owner), now + ttlMs).run();
      return !!(r && r.meta && r.meta.changes === 1);
    },
    async unlock(name, owner) {
      await init();
      await db.prepare("DELETE FROM ag_meta WHERE k = ? AND v = ?").bind("lock:" + name, JSON.stringify(owner)).run();
    },
    /* Vorgang anlegen; ein offener Vorgang mit gleichem Schlüssel („idem“) wird nicht doppelt angelegt */
    async addItem(it) {
      await init();
      const { id, idem, area, status, prio, created, updated, ...data } = it;
      try {
        const r = await db
          .prepare("INSERT INTO ag_items (id, idem, area, status, prio, created, updated, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(id, idem, area, status, prio, created, updated, JSON.stringify(data))
          .run();
        return !!(r && r.meta && r.meta.changes === 1);
      } catch (e) {
        if (/UNIQUE|constraint/i.test(String(e && e.message))) return false;
        throw e;
      }
    },
    async getItem(id) {
      await init();
      return row(await db.prepare("SELECT * FROM ag_items WHERE id = ?").bind(id).first());
    },
    async openByIdem(idem) {
      await init();
      return row(await db.prepare("SELECT * FROM ag_items WHERE idem = ? AND status IN ('offen','freigegeben')").bind(idem).first());
    },
    /* Statuswechsel nur aus dem erwarteten Status (verhindert doppelte Ausführung und Entscheidungen auf Veraltetem) */
    async setStatus(id, from, to, patch = {}, now = Date.now()) {
      await init();
      const cur = await this.getItem(id);
      if (!cur || cur.status !== from) return false;
      const { id: _i, idem, area, status, prio, created, updated, ...data } = { ...cur, ...patch };
      const r = await db.prepare("UPDATE ag_items SET status = ?, updated = ?, prio = ?, data = ? WHERE id = ? AND status = ?").bind(to, now, prio, JSON.stringify(data), id, from).run();
      return !!(r && r.meta && r.meta.changes === 1);
    },
    async listItems({ statuses = ["offen", "freigegeben"], limit = 100 } = {}) {
      await init();
      const q = "SELECT * FROM ag_items WHERE status IN (" + statuses.map(() => "?").join(",") + ") ORDER BY prio DESC, created ASC LIMIT ?";
      const r = await db.prepare(q).bind(...statuses, limit).all();
      return (r.results || []).map(row);
    },
    async recentItems(since, limit = 100) {
      await init();
      const r = await db.prepare("SELECT * FROM ag_items WHERE updated >= ? ORDER BY updated DESC LIMIT ?").bind(since, limit).all();
      return (r.results || []).map(row);
    },
    async countItems(status) {
      await init();
      const r = await db.prepare("SELECT COUNT(*) AS n FROM ag_items WHERE status = ?").bind(status).first();
      return (r && r.n) || 0;
    },
    async log(entry, now = Date.now()) {
      await init();
      await db.prepare("INSERT INTO ag_log (at, data) VALUES (?, ?)").bind(now, JSON.stringify(entry)).run();
    },
    async readLog(since = 0, limit = 200) {
      await init();
      const r = await db.prepare("SELECT n, at, data FROM ag_log WHERE at >= ? ORDER BY n DESC LIMIT ?").bind(since, limit).all();
      return (r.results || []).map((x) => ({ n: x.n, at: x.at, ...JSON.parse(x.data) }));
    },
    /* Aufräumen: Protokoll 180 Tage, erledigte Vorgänge 90 Tage */
    async sweep(now = Date.now()) {
      await init();
      await db.prepare("DELETE FROM ag_log WHERE at < ?").bind(now - 180 * 864e5).run();
      await db.prepare("DELETE FROM ag_items WHERE status NOT IN ('offen','freigegeben') AND updated < ?").bind(now - 90 * 864e5).run();
      await db.prepare("DELETE FROM ag_meta WHERE exp IS NOT NULL AND exp <= ?").bind(now).run();
    },
  };
}

/* Gerätezugang NUR lesend aus der Datenbank der Synchronisierung (kein Schreiben, kein Löschen) */
export const readOnlyVault = (db) => ({
  async get(k) {
    if (!/^v:[0-9a-f]{32}$/.test(k)) return null;
    const r = await db.prepare("SELECT v FROM kv WHERE k = ?").bind(k).first();
    return r ? JSON.parse(r.v) : null;
  },
});
