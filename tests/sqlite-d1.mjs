// Nachbildung der Cloudflare-D1-Schnittstelle (prepare/bind/first/run) über SQLite aus Node.js – nur für Tests.
import { DatabaseSync } from "node:sqlite";

export function sqliteD1(file = ":memory:") {
  const db = new DatabaseSync(file);
  return {
    raw: db,
    prepare(sql) {
      let args = [];
      // Grenzen von Cloudflare D1 wie in der Produktion (developers.cloudflare.com/d1/platform/limits):
      // höchstens 2.000.000 Byte je Zeichenkette/BLOB/Zeile, SQL-Anweisung höchstens 100.000 Byte
      if (Buffer.byteLength(sql) > 100000) throw new Error("D1_ERROR: statement too long: SQLITE_TOOBIG");
      const st = {
        bind(...a) {
          for (const x of a) if (typeof x === "string" && Buffer.byteLength(x) > 2000000) throw new Error("D1_ERROR: string or blob too big: SQLITE_TOOBIG");
          args = a;
          return st;
        },
        async first() {
          return db.prepare(sql).get(...args) || null;
        },
        async run() {
          const r = db.prepare(sql).run(...args);
          return { success: true, meta: { changes: Number(r.changes) } };
        },
        async all() {
          return { results: db.prepare(sql).all(...args) };
        },
      };
      return st;
    },
  };
}
