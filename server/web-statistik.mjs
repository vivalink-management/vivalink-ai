/* Webseiten-Besucherzahlen über Cloudflare Web Analytics (vorbereitet ab 2.33; ab Agent 1.5.0 über server/agent-daten.mjs
   eingebunden – aktiv erst mit hinterlegtem Token; nicht bereitgestellt). Cloudflare Web Analytics ist kostenlos und ohne Cookies; abgefragt wird die offizielle
   GraphQL-Analytics-Schnittstelle mit einem API-Token, das NUR „Account Analytics: Read“ hat.
   Grundsätze:
   - Nur lesende Abfrage (GraphQL „query“, keine „mutation“) an genau eine Adresse.
   - Ergebnis: Besuche und Seitenaufrufe je Tag (Summen) – keine IP-Adressen, keine Einzelbesuche, keine Seitenpfade.
   - Höchstens 31 Tage je Abfrage, einmal täglich vorgesehen; keine Kosten.
   - Token, Konto- und Seitenkennung werden nie protokolliert oder zurückgegeben.
   Hinweis: Feldnamen der Abfrage nach Cloudflare-Dokumentation (Datensatz rumPageloadEventsAdaptiveGroups); vor der
   Einrichtung einmal gegen die echte Schnittstelle prüfen (Test mit Attrappe: tests/anbindungen-233.spec.mjs). */
export const CF_GRAPHQL = "https://api.cloudflare.com/client/v4/graphql";
const ABFRAGE = `query Besuche($konto: string!, $filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) {
  viewer { accounts(filter: { accountTag: $konto }) {
    rumPageloadEventsAdaptiveGroups(limit: 100, filter: $filter, orderBy: [date_ASC]) { count sum { visits } dimensions { date } }
  } }
}`;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

export function pruefeWebStatistikKonfig(k = {}) {
  if (!k.token) return { ok: false, why: "kein Token hinterlegt" };
  if (!/^[a-f0-9]{32}$/i.test(String(k.konto || ""))) return { ok: false, why: "Kontokennung fehlt oder ungültig" };
  if (!/^[a-f0-9]{32}$/i.test(String(k.seite || ""))) return { ok: false, why: "Seitenkennung (siteTag) fehlt oder ungültig" };
  return { ok: true };
}

export async function webStatistik(http, k, von, bis) {
  const p = pruefeWebStatistikKonfig(k);
  if (!p.ok) return { ok: false, fehler: p.why };
  if (!TAG.test(von) || !TAG.test(bis) || von > bis) return { ok: false, fehler: "ungültiger Zeitraum" };
  if ((Date.parse(bis) - Date.parse(von)) / 864e5 > 30) return { ok: false, fehler: "höchstens 31 Tage je Abfrage" };
  const body = JSON.stringify({ query: ABFRAGE, variables: { konto: k.konto, filter: { AND: [{ date_geq: von }, { date_leq: bis }, { siteTag: k.seite }] } } });
  let r;
  try {
    r = await http(CF_GRAPHQL, { method: "POST", headers: { authorization: "Bearer " + k.token, "content-type": "application/json" }, body });
  } catch {
    return { ok: false, fehler: "Cloudflare nicht erreichbar", code: "netz" };
  }
  if (r.status === 401 || r.status === 403) return { ok: false, fehler: "Token ungültig oder ohne Leserecht für Analytics", code: "auth" };
  if (r.status === 429) return { ok: false, fehler: "Nutzungsgrenze erreicht – später erneut", code: "limit" };
  if (!r.ok) return { ok: false, fehler: "Cloudflare antwortete mit HTTP " + r.status, code: "http" };
  const j = await r.json().catch(() => null);
  if (!j || (Array.isArray(j.errors) && j.errors.length)) return { ok: false, fehler: "Abfrage abgelehnt" + (j && j.errors && j.errors[0] && j.errors[0].message ? ": " + String(j.errors[0].message).slice(0, 120) : ""), code: "abfrage" };
  const acc = (((j.data || {}).viewer || {}).accounts || [])[0] || {};
  const tage = (acc.rumPageloadEventsAdaptiveGroups || [])
    .filter((g) => g && g.dimensions && TAG.test(g.dimensions.date))
    .map((g) => ({ datum: g.dimensions.date, besuche: Math.max(0, Math.round(Number((g.sum || {}).visits) || 0)), aufrufe: Math.max(0, Math.round(Number(g.count) || 0)) }));
  return { ok: true, von, bis, tage, besuche: tage.reduce((s, x) => s + x.besuche, 0), aufrufe: tage.reduce((s, x) => s + x.aufrufe, 0) };
}

/* Tageswerte → Kennzahl „web“ (Besuche pro Woche) als bestätigte Werte aus automatischer Quelle */
export function alsKennzahlWoche(tage) {
  const proWoche = {};
  for (const t of tage) {
    const d = new Date(t.datum + "T12:00:00Z");
    const mo = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
    proWoche[mo] = (proWoche[mo] || 0) + t.besuche;
  }
  return Object.entries(proWoche)
    .sort()
    .map(([mo, v]) => ({ key: "web", date: mo, value: v, status: "confirmed", src: "cloudflare-web-analytics" }));
}
