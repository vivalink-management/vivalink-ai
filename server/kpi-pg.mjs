// Datenbankzugriff der Verwaltungs-Gegenstelle (PostgreSQL / Supabase), laufzeitunabhängig:
// dieselbe Datei läuft in der Edge Function (Deno) und in den automatischen Tests (Node), jeweils mit postgres.js.
//
// Sicherheit (mehrere Ebenen):
// - Jede Abfrage läuft in einer Transaktion mit SET LOCAL ROLE management_ai: Diese Rolle darf nur die eigenen
//   Zugangstabellen (Schema management_ai) und die in mapping.json freigegebenen Auswertungen LESEN – keine
//   Basistabellen mit Personendaten (Grants erzeugt scripts/verwaltung.mjs aus mapping.json).
// - Alles Lesen läuft in READ-ONLY-Transaktionen mit Zeitlimit; geschrieben wird nur über drei festgelegte Funktionen.
// - Es werden ausschließlich die zwei zugeordneten Spalten (Datum, Wert) abgefragt; Bezeichner werden geprüft
//   und maskiert. buildKpis verwirft danach alles, was keine Zahl mit Tagesdatum ist.
// - Fehler einzelner Auswertungen überspringen nur diesen Schlüssel; Einzelheiten gehen nicht nach außen.

import { V2_KEYS, V2_HISTORY_KEYS, V2_QUALITY_KEYS } from "./kpi-core.mjs";

export const ROLE = "management_ai";
// Spalten der Testdaten-Auswertung → Felder in meta.testData (nur Anzahlen und Summen, keine Einzelangaben)
export const TEST_COLS = { konten: "accounts", buchungen: "bookings", einladungen: "invitations", zahlungen_eur: "payments", erstattungen_eur: "refunds" };
const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;
const SOURCE = /^([a-z_][a-z0-9_]{0,62}\.)?[a-z_][a-z0-9_]{0,62}(\(\))?$/;
// Funktionen, die die v2-Sichten beim Lesen aufrufen (nur für die Rechte): schema.name(typ, typ)
const FN_SIG = /^[a-z_][a-z0-9_]{0,62}\.[a-z_][a-z0-9_]{0,62}\(([a-z ]{1,40}(, ?[a-z ]{1,40}){0,5})?\)$/;
export const V2_PARTS = ["aktuell", "betrieb", "verlauf", "testmodus", "qualitaet", "abgleich"];
// Spalten der Betriebs-/Meetup-Kennzahlen (Teil „betrieb“) – alle übrigen v2-Kennzahlen kommen aus „aktuell“
export const V2_BETRIEB = V2_KEYS.slice(V2_KEYS.indexOf("aktive_nutzer_30_tage"));

/* Prüft mapping.json; liefert {entries:[{key, source, fn, date, value, snapshot}], meta, errors} */
export function parseMapping(mapping, keys) {
  const entries = [],
    errors = [];
  for (const [key, m] of Object.entries(mapping || {})) {
    if (key.startsWith("_")) continue;
    if (!keys.includes(key)) {
      errors.push(key + ": unbekannter Schlüssel");
      continue;
    }
    if (!m || !m.source) continue; // noch nicht zugeordnet → übersprungen
    const src = String(m.source);
    if (!SOURCE.test(src)) errors.push(key + ": ungültige Quelle");
    else if (!IDENT.test(String(m.value || ""))) errors.push(key + ": ungültige Wertspalte");
    else if (!m.snapshot && !IDENT.test(String(m.date || ""))) errors.push(key + ": ungültige Datumsspalte");
    else entries.push({ key, source: src.replace(/\(\)$/, ""), fn: src.endsWith("()"), date: m.snapshot ? null : m.date, value: m.value, snapshot: !!m.snapshot });
  }
  const meta = mapping && mapping._meta ? mapping._meta : {};
  // Getrennt ausgewiesene Testdaten (optional): Auswertung mit genau den Spalten TEST_COLS, eine Zeile, nur Summen
  let testSource = null;
  if (meta.testdaten != null && meta.testdaten !== "") {
    const t = String(meta.testdaten);
    if (!SOURCE.test(t) || t.endsWith("()")) errors.push("_meta.testdaten: ungültige Quelle");
    else testSource = t;
  }
  // Format v2 (optional): Quellen der geprüften Geschäftskennzahlen – nur Sichten, keine Funktionsaufrufe aus der Edge Function
  const v2 = { sources: {}, functions: [], historyDate: "tag" };
  const m2 = mapping && mapping._v2 ? mapping._v2 : {};
  for (const part of V2_PARTS) {
    const src = m2[part];
    if (src == null || src === "") continue; // nicht zugeordnet → in v2 als fehlend gemeldet
    if (!SOURCE.test(String(src)) || String(src).endsWith("()")) errors.push("_v2." + part + ": ungültige Quelle");
    else v2.sources[part] = String(src);
  }
  if (m2.verlaufDatum != null && m2.verlaufDatum !== "") {
    if (!IDENT.test(String(m2.verlaufDatum))) errors.push("_v2.verlaufDatum: ungültige Spalte");
    else v2.historyDate = String(m2.verlaufDatum);
  }
  for (const f of Array.isArray(m2.funktionen) ? m2.funktionen : []) {
    if (!FN_SIG.test(String(f))) errors.push("_v2.funktionen: ungültige Signatur");
    else v2.functions.push(String(f));
  }
  return { entries, meta: { excludesTestAccounts: meta.excludesTestAccounts === true, excludesDemoMeetups: meta.excludesDemoMeetups === true, testSource }, v2, errors };
}

/* Tagesdatum in Europe/Berlin (für Momentaufnahmen ohne eigenes Datum) */
export const berlinDay = (now) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date(now));

export function pgRepo(sql, mapping, keys, { onError = () => {} } = {}) {
  const M = parseMapping(mapping, keys);
  if (M.errors.length) throw new Error("mapping.json fehlerhaft: " + M.errors.join("; "));
  const iso = (t) => new Date(t).toISOString();
  // Jede Datenbankoperation läuft in einer eigenen Transaktion, die ZUERST in die eingeschränkte Rolle wechselt und das
  // prüft (current_user). Schlägt der Wechsel fehl oder stimmt die Rolle nicht, wird nichts ausgeführt (Fehler → 503).
  // Es gibt keine Abfrage außerhalb dieser Transaktionen.
  // Zwei getrennte Anweisungen: 1) Rollenwechsel (nur für diese Transaktion), 2) Kontrolle von current_user (bei
  // Lesetransaktionen auch: Transaktion wirklich READ ONLY). Scheitert 1), bricht die Transaktion ab; stimmt 2) nicht,
  // wird eine Ausnahme ausgelöst – in beiden Fällen folgt keine weitere Anweisung, die Transaktion wird zurückgerollt.
  const asRole = async (t, readOnly) => {
    await t`select set_config('role', ${ROLE}, true), set_config('statement_timeout', '5000', true)`;
    const [r] = await t`select current_user as u, current_setting('transaction_read_only') as ro`;
    if (!r || r.u !== ROLE || (readOnly && r.ro !== "on")) throw new Error("Rollenwechsel fehlgeschlagen");
  };
  // Lesen: immer READ ONLY – PostgreSQL weist dann JEDEN Schreibvorgang ab, auch auf Tabellen, die über PUBLIC
  // beschreibbar wären (lässt sich für eine einzelne Rolle nicht entziehen), und damit auch Netzwerkaufrufe über Warteschlangen.
  const read = (fn) =>
    sql.begin("read only", async (t) => {
      await asRole(t, true);
      return fn(t);
    });
  // Schreiben: genau EIN Aufruf einer festgelegten Funktion in management_ai (einloesen/beruehren/protokollieren).
  // Die Rolle hat selbst keine Schreibrechte; der Schreibschutz der Datenbank bricht die Transaktion ab, sobald sie
  // irgendetwas außerhalb von management_ai schreibt.
  const call = (fn) =>
    sql.begin(async (t) => {
      await asRole(t, false);
      return fn(t);
    });
  return {
    pairCode: (h) => read(async (t) => {
      const [r] = await t`select expires_at, used_at from management_ai.pair_codes where code_hash = ${h}`;
      return r ? { expiresAt: new Date(r.expires_at).getTime(), usedAt: r.used_at } : null;
    }),
    // Einlösen + Gerät speichern in EINER Transaktion (in der Funktion): scheitert das Speichern, bleibt der Code unverbraucht
    redeem: (h, { name, tokenHash, now }) => call(async (t) => (await t`select management_ai.einloesen(${h}, ${name}, ${tokenHash}, ${iso(now)}) as ok`)[0].ok === true),
    device: (h) => read(async (t) => {
      const [r] = await t`select revoked_at from management_ai.devices where token_hash = ${h}`;
      return r ? { revokedAt: r.revoked_at } : null;
    }),
    touch: (h, now) => call((t) => t`select management_ai.beruehren(${h}, ${iso(now)})`).then(() => undefined),
    calls: (h, since) => read(async (t) => Number((await t`select count(*)::int as n from management_ai.calls where token_hash = ${h} and at > ${iso(since)}`)[0].n)),
    logCall: (h, now) => call((t) => t`select management_ai.protokollieren(${h}, ${iso(now)})`).then(() => undefined),
    // Angaben zur Datenbasis: gekennzeichnete Testkonten (Anzahl > 0) gelten als ausgeschlossen; ihre Daten werden
    // getrennt als Summen gemeldet. Fehler → keine Testdaten-Angabe und kein „ausgeschlossen“ (sicherer Zustand).
    meta: async () => {
      const out = { excludesTestAccounts: M.meta.excludesTestAccounts, excludesDemoMeetups: M.meta.excludesDemoMeetups };
      if (!M.meta.testSource) return out;
      try {
        const [r] = await read((t) => t`select ${t(Object.keys(TEST_COLS))} from ${t(M.meta.testSource)} as q limit 1`);
        if (r) {
          out.testData = Object.fromEntries(Object.entries(TEST_COLS).map(([c, k]) => [k, r[c] === null ? 0 : Number(r[c])]));
          if (out.testData.accounts > 0) out.excludesTestAccounts = true;
        }
      } catch (err) {
        onError("testdaten", err);
      }
      return out;
    },
    // Format v2: je Teil EINE Lesetransaktion (eigene 5-s-Grenze), nur die benannten Spalten. Scheitert ein Teil
    // (z. B. fehlendes Recht), ist er null → die Antwort meldet ihn als fehlend (meta.incomplete), nichts wird verschwiegen.
    // nur wenn mindestens eine v2-Quelle zugeordnet ist; sonst bleibt die Gegenstelle bei v1 (wie ein Server ohne v2)
    v2: !Object.keys(M.v2.sources).length ? undefined : async (now = Date.now()) => {
      const S = M.v2.sources;
      const one = (part, fn) =>
        S[part]
          ? read(fn).catch((err) => {
              onError("v2:" + part, err);
              return null;
            })
          : Promise.resolve(null);
      const STATUS = ["quoten_status", "steuerlicher_nettoumsatz_status"];
      const AKT = V2_KEYS.filter((k) => !V2_BETRIEB.includes(k));
      const [cur, bet, hist, test, qual, comp] = await Promise.all([
        one("aktuell", async (t) => (await t`select ${t([...AKT, ...STATUS])} from ${t(S.aktuell)} as q limit 1`)[0] || null),
        one("betrieb", async (t) => (await t`select ${t(V2_BETRIEB)} from ${t(S.betrieb)} as q limit 1`)[0] || null),
        one("verlauf", (t) => t`select to_char(${t(M.v2.historyDate)}::date, 'YYYY-MM-DD') as date, ${t(V2_HISTORY_KEYS)} from ${t(S.verlauf)} as q where ${t(M.v2.historyDate)}::date >= (${berlinDay(now)}::date - 31) order by 1 desc limit 32`),
        one("testmodus", async (t) => (await t`select ${t(Object.keys(TEST_COLS))} from ${t(S.testmodus)} as q limit 1`)[0] || null),
        one("qualitaet", async (t) => (await t`select ${t(V2_QUALITY_KEYS)} from ${t(S.qualitaet)} as q limit 1`)[0] || null),
        one("abgleich", (t) => t`select art, kennzahl, alt, neu, differenz, ursache, ergebnis from ${t(S.abgleich)} as q limit 50`),
      ]);
      const testData = test ? Object.fromEntries(Object.entries(TEST_COLS).map(([c, k]) => [k, test[c] === null ? NaN : Number(test[c])])) : null;
      // aktuell + betrieb zu EINEM heutigen Stand; fehlt ein Teil, fehlen genau seine Schlüssel (→ meta.missing)
      const current = cur || bet ? { ...(cur || {}), ...(bet || {}) } : null;
      return { current, history: hist ? [...hist] : null, testData, quality: qual, comparison: comp ? [...comp] : null };
    },
    // Kennzahlen aus den VORHANDENEN Auswertungen: nur lesend, nur Datum und Wert, letzte 31 Tage
    aggregates: async (now = Date.now()) => {
      const rows = [];
      for (const e of M.entries) {
        try {
          const got = await sql.begin("read only", async (t) => {
            await asRole(t, true);
            const from = e.fn ? t`${t(e.source)}()` : t`${t(e.source)}`;
            if (e.snapshot) return (await t`select ${t(e.value)} as v from ${from} as q limit 1`).map((r) => ({ d: berlinDay(now), v: r.v }));
            return t`select to_char(${t(e.date)}::date, 'YYYY-MM-DD') as d, ${t(e.value)} as v from ${from} as q where ${t(e.date)}::date >= (${berlinDay(now)}::date - 31) order by 1 desc limit 32`;
          });
          for (const r of got) rows.push({ key: e.key, date: r.d, value: r.v === null ? NaN : Number(r.v) });
        } catch (err) {
          onError(e.key, err); // nur intern protokollieren
        }
      }
      return rows;
    },
  };
}
