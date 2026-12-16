/* GitHub-OIDC-Nachweis prüfen (ab 2.48; KI-Worker 1.3.0, Agent 1.13.0) – für den geschützten Korrekturablauf.

   Warum: Der Ablauf .github/workflows/ki-korrektur.yml muss den KI-Worker und den Agenten erreichen, OHNE dass irgendwo ein
   dauerhafter Schlüssel liegt. GitHub stellt jedem Ablauf auf Anfrage (Recht „id-token: write“) einen kurzlebigen,
   signierten Nachweis aus (JWT, wenige Minuten gültig). Er belegt: dieses Repository, Zweig main, genau dieser Ablauf.
   Geprüft wird hier: Signatur (RS256, öffentliche Schlüssel von GitHub), Aussteller, Empfänger (aud), Gültigkeit,
   Repository, Zweig, Ablaufdatei, Ereignis – und dass derselbe Nachweis nur EINMAL verwendet wird.
   Es wird nichts gespeichert außer den öffentlichen Schlüsseln (1 Stunde) und verbrauchten Kennungen (bis Ablauf). */

export const OIDC = Object.freeze({
  iss: "https://token.actions.githubusercontent.com",
  jwks: "https://token.actions.githubusercontent.com/.well-known/jwks",
  repository: "vivalink-management/vivalink-ai",
  ref: "refs/heads/main",
  ablauf: "vivalink-management/vivalink-ai/.github/workflows/ki-korrektur.yml@refs/heads/main",
  ereignisse: ["workflow_dispatch", "schedule"],
  spielraumSek: 60,
  maxGueltigSek: 3600,
  jwksCacheSek: 3600,
});

const b64u = (s) => {
  const t = String(s).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const jsonTeil = (s) => JSON.parse(new TextDecoder().decode(b64u(s)));

/* cache: { get(k) → Wert|null, put(k, v, ttlSek) } – Adapter auf den Speicher des jeweiligen Workers */
async function schluessel(kid, { fetchFn, cache, neu = false }) {
  let set = neu ? null : await cache.get("oidc:jwks");
  if (!set || !Array.isArray(set.keys) || !set.keys.some((k) => k.kid === kid)) {
    const r = await fetchFn(OIDC.jwks, { headers: { accept: "application/json" } });
    if (!r.ok) return null;
    set = await r.json();
    if (!set || !Array.isArray(set.keys)) return null;
    await cache.put("oidc:jwks", { keys: set.keys.filter((k) => k.kty === "RSA").slice(0, 10).map((k) => ({ kty: k.kty, kid: k.kid, n: k.n, e: k.e, alg: k.alg || "RS256" })) }, OIDC.jwksCacheSek);
  }
  return set.keys.find((k) => k.kid === kid) || null;
}

export async function pruefeOidc(token, { aud, fetchFn, cache, now = Date.now(), erwartet = OIDC } = {}) {
  try {
    const t = String(token || "").replace(/^Bearer\s+/i, "");
    const teile = t.split(".");
    if (teile.length !== 3 || t.length > 8000) return { ok: false, grund: "kein Nachweis" };
    const kopf = jsonTeil(teile[0]),
      c = jsonTeil(teile[1]);
    if (kopf.alg !== "RS256" || !kopf.kid) return { ok: false, grund: "Verfahren" };
    const jwk = await schluessel(kopf.kid, { fetchFn, cache });
    if (!jwk) return { ok: false, grund: "Schlüssel unbekannt" };
    const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(teile[2]), new TextEncoder().encode(teile[0] + "." + teile[1]));
    if (!ok) return { ok: false, grund: "Signatur" };
    const jetzt = Math.floor(now / 1000),
      sp = erwartet.spielraumSek ?? OIDC.spielraumSek;
    if (c.iss !== erwartet.iss) return { ok: false, grund: "Aussteller" };
    if (!(c.aud === aud || (Array.isArray(c.aud) && c.aud.includes(aud)))) return { ok: false, grund: "Empfänger" };
    if (!(Number(c.exp) > jetzt - sp) || !(Number(c.iat) <= jetzt + sp) || (c.nbf && Number(c.nbf) > jetzt + sp) || Number(c.exp) - Number(c.iat) > (erwartet.maxGueltigSek ?? OIDC.maxGueltigSek)) return { ok: false, grund: "abgelaufen oder ungültig" };
    if (c.repository !== erwartet.repository || c.ref !== erwartet.ref) return { ok: false, grund: "Repository oder Zweig" };
    if (c.workflow_ref !== erwartet.ablauf) return { ok: false, grund: "Ablauf" };
    if (!erwartet.ereignisse.includes(c.event_name)) return { ok: false, grund: "Ereignis" };
    if (!c.jti || String(c.jti).length > 100) return { ok: false, grund: "Kennung" };
    // nur einmal verwendbar
    const jk = "oidc:jti:" + c.jti;
    if (await cache.get(jk)) return { ok: false, grund: "bereits verwendet" };
    await cache.put(jk, 1, Math.max(60, Number(c.exp) - jetzt + sp));
    return { ok: true, lauf: String(c.run_id || "").slice(0, 20), versuch: String(c.run_attempt || "").slice(0, 4), ereignis: c.event_name };
  } catch {
    return { ok: false, grund: "nicht lesbar" };
  }
}
