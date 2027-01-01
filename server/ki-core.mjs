// KI-Gegenstelle der Management AI (Cloudflare Workers AI) – VORBEREITET, NICHT BEREITGESTELLT.
// Bereitstellung nur nach ausdrücklicher Freigabe des Gründers (neuer Worker „vivalink-ki“, Daten gehen an Cloudflare).
//
//   POST /v1/ki/chat  {vault, messages, tools}   Authorization: Bearer <Zugang der Synchronisierung>
//                     → 200 {text, tool_calls, usage:{neurons, remaining}} | 400 | 401 | 413 | 429 (Kontingent/Limit) | 503
//   POST /v1/ki/stt   {vault, audio(base64), type} → 200 {text} | … (Spracherkennung, Whisper)
//
// Sicherheit und Kosten:
// - Zugang nur für gekoppelte Geräte: derselbe Tresor-Zugang wie bei der Synchronisierung (Hash-Vergleich, gesperrte Tresore → 401).
//   Kein API-Schlüssel im Browser: Workers AI ist eine Bindung des Workers, es gibt keinen Schlüssel.
// - Tagesbudget (BUDGET) UNTER dem kostenlosen Kontingent (10.000 Neurons/Tag): Anfragen, die es überschreiten würden,
//   werden vorher abgelehnt (429) – auch im kostenpflichtigen Workers-Tarif entstehen dadurch keine Kosten.
// - Begrenzung je Gerät und Stunde; Größenlimits; keine Protokollierung von Inhalten; Fehler ohne Einzelheiten.
// - Inhalte werden nicht gespeichert; gezählt werden nur Neurons je Tag (Schlüssel „ki:tag:JJJJ-MM-TT“).

// Modelle in Reihenfolge: Ist das erste nicht (mehr) verfügbar – z. B. außer Betrieb genommen (410) oder nur im
// kostenpflichtigen Tarif (403) –, wird das nächste versucht. Beide sind laut Cloudflare im kostenlosen Tarif nutzbar
// (Stand 11/2026; vor der Bereitstellung im Modellkatalog prüfen). Über die Variable KI_MODELS änderbar.
import { pruefeOidc } from "./oidc.mjs";

export const KI_MODELS = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/google/gemma-4-26b-a4b-it"];
export const KI_MODEL = KI_MODELS[0];
export const STT_MODEL = "@cf/openai/whisper-large-v3-turbo";
/* ab 1.6.0 (Gründer-Freigabe 22.12.2026): 8.000 → 7.200. Gilt für ALLE Pfade gemeinsam (Chat, Spracherkennung, Agent,
   Codekorrektur buchen über reserve() auf denselben Tageszähler) – 2.800 Abstand zur kostenlosen Menge (10.000) für
   Schätzfehler der letzten Anfrage. Im Tarif Workers Free kostet ein Überschreiten ohnehin nichts (nur Fehler). */
export const BUDGET = 7200; // Neurons je Tag (kostenlos: 10.000)
export const MAX_TOKENS = 800;
// ab 2.40 (vorbereitet, wirkt erst nach Bereitstellung des KI-Workers): Antwortlänge je Anfrage. Die App sendet „kurz“
// für einfache Fragen und „lang“ für Pläne und Analysen; ohne Angabe bleibt es bei 800 (ältere Apps unverändert).
// 1.200 Ausgabe-Token kosten laut Preisliste rund 245 Neurons – das Tagesbudget (ab 1.6.0: 7.200) wird wie bisher vorab reserviert.
export const LAENGE = { kurz: 400, normal: MAX_TOKENS, lang: 1500 };
/* ab 1.1.0: „lang“ nur, solange das Tagesbudget reicht; darunter automatisch „normal“ (keine abgeschnittenen Antworten
   durch ein leeres Budget, keine kostenpflichtigen Kontingente) */
export const LANG_AB_REST = 3000;
export const KI_VERSION = "1.7.0";
/* ab 1.1.0: Agent-Modus (Hintergrund-Agent ohne Gerätezugang): eigenes Teilbudget, Antwortlänge je Zweck, keine Werkzeuge */
/* ab 1.2.0 (App 2.47, vorbereitet – wirkt erst nach Bereitstellung über den geschützten Ablauf durch den Gründer):
   2.000 → 4.000 Neurons. Der Hintergrund-Agent ist jetzt der primäre Analyst (Analysen zuerst durch den eigenen
   KI-Worker statt Claude, bis 12 Anfragen je Tag). Eine Analyse wird vorsichtig mit etwa 450 Neurons geschätzt, mit 2.000
   reichten nur rund 4 je Tag. Das Gesamtbudget war 8.000, ab 1.6.0 7.200 (kostenlos: 10.000) – keine Kosten; der Chat behält mindestens 3.200 (bis 1.5.0:
   4.000) je Tag (rund 16 Antworten normaler Länge). */
export const AGENT_BUDGET = 4000;
export const AGENT_ZWECK = Object.freeze({ plan: 700, bewertung: 450, analyse: 900 });
/* ab 1.3.0: Codeanalyse für den geschützten Korrekturablauf (.github/workflows/ki-korrektur.yml). Zugang nur mit
   GitHub-OIDC-Nachweis (server/oidc.mjs), nur wenn KORREKTUR_AKTIV="1" (Freigabe des Gründers), eigenes Teilbudget
   innerhalb des Tagesbudgets, feste Obergrenze je Tag, nur das erste (bekannte) Modell → Verbrauch nie unterschätzt. */
export const CODE = Object.freeze({ budget: 2400, aufrufeJeTag: 6, maxTokens: 2000, maxZeichen: 40000, maxNachrichten: 6, aud: "vivalink-ki" });
/* ab 1.4.0 (App 2.49): austauschbare Codemodelle. Nur diese Liste ist erlaubt (Anfrage „modell“ oder Variable
   CODE_MODELL); alles andere → 400. Ausgewählt nach dem öffentlichen Modellkatalog von Cloudflare (Stand 12/2026):
   Textmodelle des kostenlosen Kontingents ohne geplante Abschaltung, mit genug Kontext für ~12.000 Zeichen Anfrage.
   Nicht aufgenommen: Modelle mit Abschaltdatum 20.11.2026 (u. a. qwq-32b, qwen3-30b, glm-5.3-flash, kimi-k2.7-code,
   deepseek-r1-distill) und sehr teure Modelle (Kontingent). Neurons je Token stehen in RATES (Preisliste).
   art: klassisch = {response, usage}; chat = OpenAI-artige Antwort {choices[0].message, finish_reason, usage};
   die Auswertung (antwortLesen) erkennt beide und die Responses-Form ({output: […]}) selbst.
   maxTokens: Antwortgrenze (bei Modellen mit Denkphase inklusive Denken – sonst bliebe für die Antwort nichts übrig). */
/* ab 1.6.0 (Gründer-Freigabe 22.12.2026): DeepSeek V4.1 Flash entfernt – laut Cloudflare nur mit bezahltem Zahlungsmittel
   nutzbar („Some models require a paid billing method“). Wird es angefragt, folgt 400 ohne KI-Aufruf. */
export const CODE_MODELLE = Object.freeze({
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { art: "klassisch", maxTokens: 2000 },
  "@cf/qwen/qwen2.5-coder-32b-instruct": { art: "klassisch", maxTokens: 2000 },
  "@cf/mistralai/mistral-small-3.1-24b-instruct": { art: "klassisch", maxTokens: 2000 },
  // ab 1.7.0: „aufwand: niedrig“ (nur auf Anfrage des Werkzeugs nach einer leeren Antwort) → geringe Denkphase. Laut
  // Modellbeschreibung von Cloudflare: Stufen low/medium(Standard)/high, abschalten nicht möglich. Lehnt das Modell den
  // Parameter ab, wird derselbe Aufruf einmal ohne ihn wiederholt (Eingabefehler verbrauchen keine Ausgabe-Token).
  "@cf/openai/gpt-oss-120b": { art: "chat", maxTokens: 5000, aufwandNiedrig: { reasoning: { effort: "low" } } },
  "@cf/google/gemma-4-26b-a4b-it": { art: "chat", maxTokens: 3000, extra: { chat_template_kwargs: { enable_thinking: false } } },
});
export const CODE_STANDARD = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
/* Antwort eines beliebigen unterstützten Modells vereinheitlichen: Text, Abbruchgrund, Token. Nichts wird erfunden:
   unbekannte Angaben bleiben null bzw. „unbekannt“. */
export function antwortLesen(out, maxTok) {
  const o = out && typeof out === "object" ? out : {};
  let text = "",
    abbruch = null;
  const u = o.usage || {};
  if (typeof o.response === "string") text = o.response;
  else if (o.response && typeof o.response === "object") text = JSON.stringify(o.response);
  else if (Array.isArray(o.choices) && o.choices[0]) {
    const c = o.choices[0];
    text = String((c.message && c.message.content) || c.text || "");
    abbruch = c.finish_reason || null;
  } else if (Array.isArray(o.output)) {
    for (const it of o.output) if (it && it.type === "message" && Array.isArray(it.content)) for (const c of it.content) if (c && typeof c.text === "string") text += c.text;
    abbruch = o.status === "incomplete" ? "length" : o.status === "completed" ? "stop" : null;
  }
  const ein = Number.isFinite(u.prompt_tokens) ? u.prompt_tokens : Number.isFinite(u.input_tokens) ? u.input_tokens : null;
  const aus = Number.isFinite(u.completion_tokens) ? u.completion_tokens : Number.isFinite(u.output_tokens) ? u.output_tokens : null;
  if (!abbruch && aus != null && maxTok && aus >= maxTok - 2) abbruch = "length";
  const ab = abbruch === "length" ? "laenge" : abbruch === "stop" ? "stop" : abbruch ? String(abbruch).slice(0, 20) : "unbekannt";
  // ab 1.7.0: Token der Denkphase, sofern das Modell sie meldet (sonst null – nichts wird geschätzt)
  const det = u.completion_tokens_details || u.output_tokens_details || {};
  const denken = Number.isFinite(det.reasoning_tokens) ? det.reasoning_tokens : null;
  return { text, abbruch: ab, ein, aus, denken };
}
export const agentUrlOk = (u) => /^https:\/\/vivalink-agent\.[a-z0-9-]+\.workers\.dev$/.test(String(u || ""));
export const maxTokens = (l) => LAENGE[l] || MAX_TOKENS;
export const PER_HOUR = 120;
export const AUTH_FAILS = 30; // Fehlversuche je Absender in 10 Minuten
async function handleCode({ auth, body, client, now }, { ai, store, models, fetchFn, korrekturAktiv, oidcPruefen, codeModell = null }) {
  if (!korrekturAktiv || !fetchFn) return json(404, { error: "not found" });
  if (await blocked(store, client, now)) return json(429, { error: "too many attempts" });
  if (typeof body !== "string" || body.length > CODE.maxZeichen + 4000) return json(413, { error: "too large" });
  const cache = { get: (k) => store.get("ki:" + k), put: (k, v, ttl) => store.put("ki:" + k, v, ttl) };
  const n = await oidcPruefen(auth, { aud: CODE.aud, fetchFn, cache, now });
  if (!n || !n.ok) {
    await authFailed(store, client, now);
    return json(401, { error: "unauthorized", grund: String((n && n.grund) || "").slice(0, 40) });
  }
  let b;
  try {
    b = JSON.parse(body);
  } catch {
    return json(400, { error: "bad json" });
  }
  const m = b && b.zweck === "code" && Array.isArray(b.messages) ? b.messages : null;
  if (!m || !m.length || m.length > CODE.maxNachrichten) return json(400, { error: "bad request" });
  let total = 0;
  const messages = [];
  for (const x of m) {
    if (!x || !["system", "user", "assistant"].includes(x.role) || typeof x.content !== "string") return json(400, { error: "bad request" });
    total += x.content.length;
    messages.push({ role: x.role, content: x.content });
  }
  if (total > CODE.maxZeichen) return json(413, { error: "too large" });
  // ab 1.4.0: Modell aus der festen Liste (Anfrage → Variable CODE_MODELL → Standard). Unbekanntes wird abgelehnt.
  if (b.modell != null && !(typeof b.modell === "string" && Object.hasOwn(CODE_MODELLE, b.modell))) return json(400, { error: "modell" });
  const model = b.modell || (Object.hasOwn(CODE_MODELLE, codeModell || "") ? codeModell : CODE_STANDARD);
  const M = CODE_MODELLE[model];
  const est = estimateChat(messages, [], model, M.maxTokens);
  const ck = "ki:code:" + day(now);
  const c = (await store.get(ck)) || { neurons: 0, aufrufe: 0 };
  if (c.aufrufe >= CODE.aufrufeJeTag) return json(429, { error: "aufrufe" });
  if (c.neurons + est > CODE.budget) return json(429, { error: "budget" });
  const r = await reserve(store, "korrektur", est, now);
  if (!r.ok) return json(429, { error: r.why });
  await store.put(ck, { neurons: c.neurons + est, aufrufe: c.aufrufe + 1 }, 3 * 86400);
  const korr = async (used) => {
    const d = (await store.get(ck)) || { neurons: 0, aufrufe: 0 };
    d.neurons = Math.max(0, d.neurons - est + used);
    await store.put(ck, d, 3 * 86400);
  };
  try {
    const t0 = Date.now();
    const basisParam = { messages, max_tokens: M.maxTokens, temperature: 0.1, ...(M.extra || {}) };
    let aufwand = null,
      out;
    if (b.aufwand === "niedrig" && M.aufwandNiedrig) {
      try {
        out = await ai.run(model, { ...basisParam, ...M.aufwandNiedrig });
        aufwand = "niedrig";
      } catch (e) {
        if (!/\b(5006|400)\b|validat|invalid|schema|unrecognized|unknown/i.test(String((e && e.message) || e))) throw e;
        aufwand = "nicht_unterstuetzt";
      }
    } else if (b.aufwand === "niedrig") aufwand = "nicht_unterstuetzt";
    if (!out) out = await ai.run(model, basisParam);
    const a = antwortLesen(out, M.maxTokens);
    const [ni, no] = rate(model);
    // Verbrauch nur aus echten Token-Angaben; fehlen sie, bleibt die (vorsichtige) Schätzung gebucht
    const used = a.ein != null ? Math.max(1, Math.ceil(a.ein * ni + (a.aus || 0) * no)) : est;
    await book(store, r, used);
    await korr(used);
    // Nur technische Angaben zurück; Inhalte werden nicht gespeichert oder protokolliert
    return json(200, { text: a.text.slice(0, 24000), model, abbruch: a.abbruch, ...(aufwand ? { aufwand } : {}), usage: { neurons: used, eingabe: a.ein, ausgabe: a.aus, denken: a.denken, grenze: M.maxTokens, dauerMs: Date.now() - t0 }, lauf: n.lauf });
  } catch (e) {
    const msg = String((e && e.message) || e);
    const verfuegbar = !/\b(410|403|5028|5035|404|5007)\b/.test(msg);
    await book(store, r, verfuegbar ? est : 0);
    await korr(verfuegbar ? est : 0);
    // Fehlerart ohne Einzelheiten (kein Inhalt): Modell nicht verfügbar / Eingabe abgelehnt / sonstiger Modellfehler
    const code = !verfuegbar ? "modell_nicht_verfuegbar" : /\b(5006|400)\b|validat|invalid|schema/i.test(msg) ? "modell_eingabe" : /context|too long|length/i.test(msg) ? "kontext_zu_lang" : "modell_fehler";
    return json(503, { error: "unavailable", code, model });
  }
}
// Neurons je Token laut Preisliste Workers AI (Stand 11/2026). Für Modelle ohne bekannte Werte wird vorsichtig
// (deutlich höher) geschätzt, damit das Tagesbudget nie unterschätzt wird.
// ab 1.4.0 ergänzt um die Codemodelle (Preisliste Workers AI, Neurons je Million Token, Stand 12/2026)
const RATES = {
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": [26668 / 1e6, 204805 / 1e6],
  "@cf/qwen/qwen2.5-coder-32b-instruct": [60000 / 1e6, 90909 / 1e6],
  "@cf/mistralai/mistral-small-3.1-24b-instruct": [31876 / 1e6, 50488 / 1e6],
  "@cf/openai/gpt-oss-120b": [31818 / 1e6, 68182 / 1e6],
  "@cf/google/gemma-4-26b-a4b-it": [9091 / 1e6, 27273 / 1e6],
};
export const rateVon = (m) => RATES[m] || RATE_UNKNOWN;
const RATE_UNKNOWN = [60000 / 1e6, 400000 / 1e6];
const rate = (m) => RATES[m] || RATE_UNKNOWN;
const N_STT_MIN = 46.63;
const ID_RE = /^[0-9a-f]{32}$/; // wie Tresor-Kennungen der Synchronisierung

async function sha256hex(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const json = (status, body) => ({ status, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(body) });
const day = (now) => new Date(now).toISOString().slice(0, 10);

export function estimateChat(messages, tools, model = KI_MODEL, maxOut = MAX_TOKENS) {
  const chars = JSON.stringify(messages).length + JSON.stringify(tools || []).length;
  const [ni, no] = rate(model);
  return Math.ceil((chars / 3) * ni + maxOut * no); // ~3 Zeichen je Token (Deutsch, eher zu viel geschätzt)
}
export const estimateStt = (b64len) => Math.ceil(Math.max(0.1, (b64len * 0.75) / 4000 / 60) * N_STT_MIN); // ~32 kbit/s, aufgerundet

async function authorize(store, b, auth) {
  const tok = String(auth || "").replace(/^Bearer\s+/i, "");
  if (!b || !ID_RE.test(String(b.vault || "")) || !/^[0-9a-f]{64}$/.test(tok)) return false;
  const cur = await store.get("v:" + b.vault);
  return !!(cur && !cur.revoked && cur.th === (await sha256hex(tok)));
}
/* Vorab-Buchung: Die geschätzten Neurons werden VOR dem Aufruf gebucht (gleichzeitige Anfragen sehen sie sofort) und
   danach auf den tatsächlichen Verbrauch korrigiert – nie nach unten unter die Schätzung, wenn keine Angabe vorliegt. */
async function reserve(store, vault, est, now) {
  const hk = "ki:std:" + (await sha256hex(vault)).slice(0, 24) + ":" + Math.floor(now / 3600e3);
  const h = (await store.get(hk)) || { n: 0 };
  if (h.n >= PER_HOUR) return { ok: false, why: "limit" };
  const dk = "ki:tag:" + day(now);
  const d = (await store.get(dk)) || { neurons: 0 };
  if (d.neurons + est > BUDGET) return { ok: false, why: "budget", remaining: Math.max(0, BUDGET - d.neurons) };
  await store.put(hk, { n: h.n + 1 }, 7200);
  await store.put(dk, { neurons: d.neurons + est }, 3 * 86400);
  return { ok: true, dk, est };
}
async function book(store, r, neurons) {
  const d = (await store.get(r.dk)) || { neurons: 0 };
  d.neurons = Math.max(0, d.neurons - r.est + neurons);
  await store.put(r.dk, d, 3 * 86400);
  return Math.max(0, BUDGET - d.neurons);
}
async function authFailed(store, client, now) {
  if (!client) return false;
  const k = "ki:fail:" + (await sha256hex("c:" + client)).slice(0, 24);
  const c = (await store.get(k)) || { n: 0, until: now + 600e3 };
  if (c.until < now) (c.n = 0), (c.until = now + 600e3);
  c.n++;
  await store.put(k, c, 600);
  return c.n > AUTH_FAILS;
}
async function blocked(store, client, now) {
  if (!client) return false;
  const c = await store.get("ki:fail:" + (await sha256hex("c:" + client)).slice(0, 24));
  return !!(c && c.until >= now && c.n >= AUTH_FAILS);
}

function cleanMessages(m) {
  if (!Array.isArray(m) || !m.length || m.length > 40) return null;
  const out = [];
  let total = 0;
  for (const x of m) {
    if (!x || !["system", "user", "assistant", "tool"].includes(x.role)) return null;
    const content = typeof x.content === "string" ? x.content : "";
    if (content.length > 8000) return null;
    total += content.length;
    const o = { role: x.role, content };
    if (x.role === "tool" && typeof x.name === "string") o.name = x.name.slice(0, 64);
    if (x.role === "assistant" && Array.isArray(x.tool_calls)) o.tool_calls = x.tool_calls.slice(0, 6).map((c) => ({ name: String(c.name || "").slice(0, 64), arguments: c.arguments && typeof c.arguments === "object" ? c.arguments : {} }));
    out.push(o);
  }
  return total > 60000 ? null : out;
}
/* Werkzeugrunden in eine Form bringen, die jedes Textmodell von Workers AI annimmt: Werkzeugaufrufe des Assistenten als
   kurzer Text, Werkzeugergebnisse (role "tool") gesammelt als Nutzer-Nachricht. So funktionieren auch App-Versionen,
   die Werkzeugergebnisse noch als role "tool" senden (2.11.0). */
export function normalizeMessages(messages) {
  const out = [];
  let pending = [];
  const flush = () => {
    if (!pending.length) return;
    out.push({ role: "user", content: "Ergebnisse der Werkzeuge (Daten der App):\n" + pending.join("\n\n") + "\n\nBeantworte jetzt die ursprüngliche Frage auf Deutsch. Erfinde nichts." });
    pending = [];
  };
  for (const m of messages) {
    if (m.role === "tool") {
      pending.push("### " + (m.name || "werkzeug") + "\n" + m.content);
      continue;
    }
    flush();
    if (m.role === "assistant" && Array.isArray(m.tool_calls) && m.tool_calls.length)
      out.push({ role: "assistant", content: (m.content ? m.content + " " : "") + "(Werkzeuge aufgerufen: " + m.tool_calls.map((c) => c.name).join(", ") + ")" });
    else out.push({ role: m.role, content: m.content || (m.role === "assistant" ? "(keine Angabe)" : "") });
  }
  flush();
  return out;
}
function cleanTools(t) {
  if (t == null) return [];
  if (!Array.isArray(t) || t.length > 20 || JSON.stringify(t).length > 20000) return null;
  return t.filter((x) => x && x.type === "function" && x.function && /^[a-z_]{2,40}$/.test(x.function.name));
}

/* Eigentümer (ab 02.12.2026): Nur der Tresor des Gründers darf die KI nutzen. Den Synchronisierungs-Server kann jeder
   erreichen und dort einen eigenen Tresor anlegen – ein gültiger Tresor allein genügt daher nicht. owners: Prüfsummen
   sha256("agent:" + Tresor-Kennung), wie beim Hintergrund-Agenten (Worker-Secret KI_OWNER). Der Worker übergibt immer
   eine Liste; ist sie leer, wird jede Anfrage abgelehnt. */
export const ownerHash = (vault) => sha256hex("agent:" + vault);
export const parseOwners = (s) => String(s || "").split(",").map((x) => x.trim()).filter((x) => /^[0-9a-f]{64}$/.test(x));
export async function handleKi({ method, path, auth, body, client = "", now = Date.now() }, { ai, store, models = KI_MODELS, owners, agentUrl = null, fetchFn = null, korrekturAktiv = false, oidcPruefen = pruefeOidc, codeModell = null }) {
  try {
    // Erreichbarkeit für die App (ohne Zugang, ohne Daten, ohne KI-Aufruf); ab 1.1.0 mit Version und Agent-Modus
    if (method === "GET" && path === "/v1/ki/status") {
      // ab 1.5.0 (App 2.51): echte Codeaufrufe und Neurons des laufenden UTC-Tages (nur Zähler, keine Inhalte) – damit
      // Statistiken echte KI-Nutzung von technischen Prüfungen ohne KI unterscheiden können
      let codeHeute;
      if (korrekturAktiv) {
        const c = (await store.get("ki:code:" + day(now))) || { neurons: 0, aufrufe: 0 };
        codeHeute = { aufrufe: c.aufrufe || 0, neurons: Math.round(c.neurons || 0), grenzeAufrufe: CODE.aufrufeJeTag, grenzeNeurons: CODE.budget };
      }
      return json(200, { ok: true, service: "vivalink-ki", budget: BUDGET, version: KI_VERSION, agentModus: !!(agentUrlOk(agentUrl) && fetchFn), korrektur: !!korrekturAktiv, ...(korrekturAktiv ? { codeModell: Object.hasOwn(CODE_MODELLE, codeModell || "") ? codeModell : CODE_STANDARD, codeModelle: Object.keys(CODE_MODELLE).length, codeHeute } : {}) });
    }
    if (method === "POST" && path === "/v1/ki/agent") return await handleAgentModus({ body, client, now }, { ai, store, models, agentUrl, fetchFn });
    if (method === "POST" && path === "/v1/ki/code") return await handleCode({ auth, body, client, now }, { ai, store, models, fetchFn, korrekturAktiv, oidcPruefen, codeModell });
    if (method !== "POST" || !/^\/v1\/ki\/(chat|stt)$/.test(path)) return json(404, { error: "not found" });
    if (await blocked(store, client, now)) return json(429, { error: "too many attempts" });
    if (typeof body !== "string" || body.length > 3_000_000) return json(413, { error: "too large" });
    let b;
    try {
      b = JSON.parse(body);
    } catch {
      return json(400, { error: "bad json" });
    }
    if (!(await authorize(store, b, auth))) {
      await authFailed(store, client, now);
      return json(401, { error: "unauthorized" });
    }
    if (owners !== undefined && !(Array.isArray(owners) && owners.includes(await ownerHash(b.vault)))) {
      await authFailed(store, client, now);
      return json(403, { error: Array.isArray(owners) && owners.length ? "fremder Speicher" : "nicht zugeordnet" });
    }
    if (path.endsWith("/stt")) {
      if (typeof b.audio !== "string" || !b.audio.length || b.audio.length > 2_500_000 || !/^[A-Za-z0-9+/=]+$/.test(b.audio)) return json(400, { error: "bad audio" });
      const est = estimateStt(b.audio.length);
      const r = await reserve(store, b.vault, est, now);
      if (!r.ok) return json(429, { error: r.why });
      const out = await ai.run(STT_MODEL, { audio: b.audio, language: "de" });
      await book(store, r, est);
      return json(200, { text: String((out && out.text) || "").slice(0, 4000) });
    }
    const cm = cleanMessages(b.messages),
      messages = cm && normalizeMessages(cm);
    let tools = cleanTools(b.tools);
    if (!messages || !tools) return json(400, { error: "bad request" });
    // Folgen auf die letzte Nachricht Werkzeugergebnisse (App 2.11.0), soll das Modell antworten statt erneut Werkzeuge
    // aufzurufen (Live-Diagnose 27.11.2026: mit angebotenen Werkzeugen rief Llama sie sonst erneut auf)
    if (cm[cm.length - 1].role === "tool") tools = [];
    // Schätzung mit dem teuersten möglichen Modell der Liste (falls auf das nächste ausgewichen wird)
    let mt = maxTokens(b.laenge);
    if (b.laenge === "lang") {
      const d = (await store.get("ki:tag:" + day(now))) || { neurons: 0 };
      if (BUDGET - d.neurons < LANG_AB_REST) mt = LAENGE.normal;
    }
    const est = Math.max(...models.map((m) => estimateChat(messages, tools, m, mt)));
    const r = await reserve(store, b.vault, est, now);
    if (!r.ok) return json(429, { error: r.why, remaining: r.remaining });
    let out = null,
      model = null;
    for (const m of models) {
      try {
        out = await ai.run(m, { messages, ...(tools.length ? { tools } : {}), max_tokens: mt, temperature: 0.3 });
        model = m;
        break;
      } catch (e) {
        const msg = String((e && e.message) || e);
        if (/\b(410|403|5028|5035|404|5007)\b/.test(msg)) continue; // Modell nicht verfügbar → nächstes
        // Eingabe abgelehnt (keine Rechenleistung verbraucht) bzw. anderer Fehler: grober Code, keine Inhalte
        const code = /\b(5006|400)\b|validat|invalid|schema/i.test(msg) ? "modell_eingabe" : "modell_fehler";
        console.error("ki", code, (msg.match(/\b\d{4}\b/) || [""])[0]); // nur Fehlercode, nie Inhalte
        await book(store, r, code === "modell_eingabe" ? 0 : est);
        return json(503, { error: "unavailable", code });
      }
    }
    if (!model) {
      await book(store, r, 0);
      return json(503, { error: "unavailable", code: "modell_nicht_verfuegbar" });
    }
    const u = out && out.usage;
    const [ni, no] = rate(model);
    const used = u && Number.isFinite(u.prompt_tokens) ? Math.max(1, Math.ceil(u.prompt_tokens * ni + (u.completion_tokens || 0) * no)) : est;
    const remaining = await book(store, r, used);
    const calls = Array.isArray(out && out.tool_calls) ? out.tool_calls.slice(0, 6).map((c) => ({ name: String(c.name || "").slice(0, 64), arguments: typeof c.arguments === "string" ? safeJson(c.arguments) : c.arguments || {} })) : [];
    return json(200, { text: String((out && out.response) || "").slice(0, 12000), tool_calls: calls, model, usage: { neurons: used, remaining } });
  } catch {
    return json(503, { error: "unavailable" }); // keine Einzelheiten, keine Inhalte
  }
}
function safeJson(s) {
  try {
    const o = JSON.parse(s);
    return o && typeof o === "object" ? o : {};
  } catch {
    return {};
  }
}

/* ab 1.1.0: Agent-Modus. Kein Gerätezugang: Der Hintergrund-Agent legt eine Einmal-Kennung an; der KI-Worker fragt beim
   Agenten nach, ob Kennung und Prüfsumme der Nachrichten stimmen (nur einmal gültig, 2 Minuten). Eigenes Teilbudget
   (AGENT_BUDGET) innerhalb des Tagesbudgets; keine Werkzeuge; Antwortlänge je Zweck. Ohne AGENT_URL → 404. */
async function handleAgentModus({ body, client, now }, { ai, store, models, agentUrl, fetchFn }) {
  if (!agentUrlOk(agentUrl) || !fetchFn) return json(404, { error: "not found" });
  if (await blocked(store, client, now)) return json(429, { error: "too many attempts" });
  if (typeof body !== "string" || body.length > 30000) return json(413, { error: "too large" });
  let b;
  try {
    b = JSON.parse(body);
  } catch {
    return json(400, { error: "bad json" });
  }
  if (!/^[0-9a-f]{40}$/.test(String(b.nonce || "")) || !AGENT_ZWECK[b.zweck]) return json(400, { error: "bad request" });
  const cm = cleanMessages(b.messages),
    messages = cm && normalizeMessages(cm);
  if (!messages || cm.some((m) => m.role === "tool")) return json(400, { error: "bad request" });
  const h = await sha256hex(JSON.stringify(b.messages));
  let ok = false,
    weg = true;
  try {
    const r = await fetchFn(agentUrl + "/v1/agent/ki-nachweis", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nonce: b.nonce, h }) });
    const t = await r.text();
    // ab 1.1.1: Rückweg zum Agenten gescheitert (z. B. Cloudflare 1042, Zeitüberschreitung) ≠ Anmeldung abgelehnt
    // Der Agent antwortet immer mit JSON; eine Cloudflare-Fehlerseite („error code: 1042“) oder ein anderer Text ist der gescheiterte Rückweg.
    try {
      ok = r.ok && JSON.parse(t).ok === true;
    } catch {
      weg = false;
    }
    if (/error code:/i.test(t)) weg = false;
  } catch {
    weg = false;
  }
  if (!weg) return json(502, { error: "agent unreachable" });
  if (!ok) {
    await authFailed(store, client, now);
    return json(401, { error: "unauthorized" });
  }
  const mt = AGENT_ZWECK[b.zweck];
  const est = Math.max(...models.map((m) => estimateChat(messages, [], m, mt)));
  const ak = "ki:agent:" + day(now);
  const a = (await store.get(ak)) || { neurons: 0 };
  if (a.neurons + est > AGENT_BUDGET) return json(429, { error: "budget" });
  const r = await reserve(store, "agent", est, now);
  if (!r.ok) return json(429, { error: r.why });
  await store.put(ak, { neurons: a.neurons + est }, 3 * 86400);
  for (const m of models) {
    try {
      const out = await ai.run(m, { messages, max_tokens: mt, temperature: 0.2 });
      const u = out && out.usage;
      const [ni, no] = rate(m);
      const used = u && Number.isFinite(u.prompt_tokens) ? Math.max(1, Math.ceil(u.prompt_tokens * ni + (u.completion_tokens || 0) * no)) : est;
      await book(store, r, used);
      return json(200, { text: String((out && out.response) || "").slice(0, 4000), model: m, usage: { neurons: used } });
    } catch (e) {
      if (/\b(410|403|5028|5035|404|5007)\b/.test(String((e && e.message) || e))) continue;
      await book(store, r, est);
      return json(503, { error: "unavailable" });
    }
  }
  await book(store, r, 0);
  return json(503, { error: "unavailable" });
}
