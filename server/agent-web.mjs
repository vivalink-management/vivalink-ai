// Webseiten-Prüfung des Hintergrund-Agenten (ab 1.4.0) – täglich, schonend, nur öffentliche GET-Abrufe ohne Zugang.
// Prüft die vom Gründer eingetragene Webseite (Einstellung „webseite“) auf:
//  - Sicherheit (nur Kopfzeilen und Weiterleitung, keine Angriffe, keine Formulare, keine Anmeldeversuche),
//  - technische Funktion (interne Links der Startseite, höchstens WEBPRUEFUNG.maxLinks; Seitengröße),
//  - Inhalt und Auffindbarkeit (Titel, Beschreibung, Sprache, Viewport, kanonische Adresse, Bildbeschreibungen, Sitemap),
//  - Domainwechsel (die Seite nennt selbst eine andere Hauptadresse → Hinweis mit Vorschlag; NIE eine DNS- oder Domainänderung).
// Gespeichert werden nur Befund-Codes, Zahlen und Pfade eigener Seiten – keine Seiteninhalte, keine personenbezogenen Daten.
// Der Agent ändert die Webseite nie selbst („webseite.aendern“ ist dauerhaft verboten); er schlägt Änderungen nur vor.

export const WEBPRUEFUNG = Object.freeze({ maxLinks: 6, grossBytes: 1.5e6, titel: [10, 65], beschreibung: [50, 160] });

const str = (s, n) => String(s == null ? "" : s).slice(0, n);
const hostBasis = (h) => String(h || "").toLowerCase().replace(/^www\./, "");

/* Adresse der Webseite (Einstellung des Gründers): nur https, ohne Zugangsdaten, Abfrage oder Fragment; nur Startseite oder Pfad */
export function pruefeWebAdresse(s) {
  if (s == null || s === "") return { ok: true, url: null };
  let u;
  try {
    u = new URL(String(s).trim());
  } catch {
    return { ok: false, why: "keine gültige Adresse" };
  }
  if (u.protocol !== "https:") return { ok: false, why: "nur https:// erlaubt" };
  if (u.username || u.password) return { ok: false, why: "keine Zugangsdaten in der Adresse" };
  if (u.search || u.hash) return { ok: false, why: "ohne ?-Parameter und #-Anker" };
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)) return { ok: false, why: "nur öffentliche Domains" };
  if (String(s).length > 200) return { ok: false, why: "zu lang" };
  return { ok: true, url: u.href };
}

/* Einfache, robuste Auswertung des HTML-Kopfs (kein DOM im Worker; nur Attribute, keine Texte gespeichert) */
const attr = (tag, name) => {
  const m = tag.match(new RegExp("\\s" + name + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i"));
  return m ? (m[2] ?? m[3] ?? m[4] ?? "") : null;
};
const tags = (html, name) => html.match(new RegExp("<" + name + "\\b[^>]*>", "gi")) || [];
function metaInhalt(html, key) {
  for (const t of tags(html, "meta")) if ((attr(t, "name") || attr(t, "property") || "").toLowerCase() === key) return attr(t, "content");
  return null;
}
function linkHref(html, rel) {
  for (const t of tags(html, "link")) if ((attr(t, "rel") || "").toLowerCase().split(/\s+/).includes(rel)) return attr(t, "href");
  return null;
}
const decode = (s) => String(s).replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/* Eigene, prüfbare Links der Startseite: gleiche Herkunft, Seiten/Stil/Skript, ohne Anker und Abfragen; höchstens n */
export function interneLinks(html, basis, n = WEBPRUEFUNG.maxLinks) {
  const b = new URL(basis);
  const out = [];
  const kandidaten = [...tags(html, "a").map((t) => attr(t, "href")), ...tags(html, "link").filter((t) => /stylesheet/i.test(attr(t, "rel") || "")).map((t) => attr(t, "href")), ...tags(html, "script").map((t) => attr(t, "src"))];
  for (const h of kandidaten) {
    if (!h || /^(mailto:|tel:|javascript:|data:|#)/i.test(h)) continue;
    let u;
    try {
      u = new URL(decode(h), b);
    } catch {
      continue;
    }
    if (u.origin !== b.origin || u.search) continue;
    u.hash = "";
    if (u.href === b.href || out.includes(u.href)) continue;
    out.push(u.href);
    if (out.length >= n) break;
  }
  return out;
}

/* Befunde aus den Abrufen ableiten – reine Funktion (getestet ohne Netz).
   start: { status, text, headers: {name→wert, klein}, url }; http: { status, location } | null; robots/sitemap: Status */
export function analysiereSeite({ url, start, http = null, robots = 0, sitemap = 0, links = [], eigeneDomains = [] }) {
  const sicherheit = [],
    inhalt = [],
    technik = [];
  const h = start.headers || {};
  const html = String(start.text || "");
  // Sicherheit (schonend: nur Antwort-Kopfzeilen und Weiterleitung von http auf https)
  // ab 1.5.1: Endungen auf der HSTS-Preload-Liste der Browser (z. B. .dev, also auch workers.dev): Browser erzwingen HTTPS
  // dort ohnehin; fehlende HSTS-Kopfzeile und fehlende http→https-Umleitung sind dann kein Risiko für Besucher und werden
  // nur als „abgedeckt“ vermerkt (nach einem Domainwechsel auf eine andere Endung wieder als Befund).
  const vorgeladen = hstsVorgeladen(url);
  const abgedeckt = [];
  const sich = (code) => (vorgeladen && (code === "kein_hsts" || code === "http_ohne_weiterleitung") ? abgedeckt : sicherheit).push(code);
  if (!h["strict-transport-security"]) sich("kein_hsts");
  if (!/nosniff/i.test(h["x-content-type-options"] || "")) sicherheit.push("kein_nosniff");
  // ab 1.5.1: CSP auch aus <meta http-equiv> (gilt laut Standard nicht für frame-ancestors → Rahmenschutz nur über Kopfzeilen)
  const metaCsp = tags(html, "meta").map((t) => ((attr(t, "http-equiv") || "").toLowerCase() === "content-security-policy" ? attr(t, "content") : null)).find(Boolean) || "";
  const csp = h["content-security-policy"] || "";
  if (!/frame-ancestors/i.test(csp) && !/^(deny|sameorigin)$/i.test(String(h["x-frame-options"] || "").trim())) sicherheit.push("kein_rahmenschutz");
  if (!h["referrer-policy"]) sicherheit.push("keine_referrer_policy");
  if (!csp && !metaCsp) sicherheit.push("keine_csp");
  if (http && http.status >= 200 && http.status < 300) sich("http_ohne_weiterleitung");
  else if (http && http.status >= 300 && http.status < 400 && !/^https:/i.test(http.location || "")) sich("http_ohne_weiterleitung");
  const gemischt = [...tags(html, "script"), ...tags(html, "img"), ...tags(html, "link"), ...tags(html, "iframe")].some((t) => /^http:\/\//i.test(attr(t, "src") || attr(t, "href") || ""));
  if (gemischt) sicherheit.push("gemischte_inhalte");
  // Inhalt und Auffindbarkeit
  const titel = ((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || "").trim();
  if (!titel) inhalt.push("kein_titel");
  else if (titel.length < WEBPRUEFUNG.titel[0] || titel.length > WEBPRUEFUNG.titel[1]) inhalt.push("titel_laenge");
  const beschr = (metaInhalt(html, "description") || "").trim();
  if (!beschr) inhalt.push("keine_beschreibung");
  else if (beschr.length < WEBPRUEFUNG.beschreibung[0] || beschr.length > WEBPRUEFUNG.beschreibung[1]) inhalt.push("beschreibung_laenge");
  const htmlTag = tags(html, "html")[0] || "";
  if (!attr(htmlTag, "lang")) inhalt.push("keine_sprache");
  if (!metaInhalt(html, "viewport")) inhalt.push("kein_viewport");
  const kanon = linkHref(html, "canonical") || metaInhalt(html, "og:url");
  if (!kanon) inhalt.push("keine_kanonische_adresse");
  const ohneAlt = tags(html, "img").filter((t) => attr(t, "alt") === null).length;
  if (ohneAlt) inhalt.push("bilder_ohne_alt");
  if (!metaInhalt(html, "og:title") && !metaInhalt(html, "og:image")) inhalt.push("keine_vorschau_daten");
  if (robots && robots !== 200) inhalt.push("keine_robots");
  if (sitemap && sitemap !== 200) inhalt.push("keine_sitemap");
  // Technik
  const bytes = new TextEncoder().encode(html).length;
  if (bytes > WEBPRUEFUNG.grossBytes) technik.push("seite_gross");
  const defekt = links.filter((l) => !(l.status >= 200 && l.status < 400)).map((l) => ({ pfad: str(new URL(l.url).pathname, 80), status: l.status || 0 }));
  // Domainwechsel: die Seite nennt eine andere Hauptadresse (kanonisch/og:url) – nur Hinweis
  let hauptadresse = null;
  if (kanon) {
    try {
      const k = new URL(decode(kanon), url);
      if (k.protocol === "https:" && hostBasis(k.hostname) !== hostBasis(new URL(url).hostname)) hauptadresse = { host: k.hostname.toLowerCase(), url: k.origin + "/", eigen: eigeneDomains.some((d) => hostBasis(k.hostname) === hostBasis(d) || k.hostname.toLowerCase().endsWith("." + d)) };
    } catch {}
  }
  return { sicherheit, abgedeckt, inhalt, technik, defekt, bytes, ohneAlt, hauptadresse };
}

/* ab 1.5.1: Domain-Endungen, die vollständig auf der HSTS-Preload-Liste der Browser stehen (Chromium, Firefox, Safari).
   Bewusst nur sicher belegte Endungen; im Zweifel bleibt es beim Befund. */
export const HSTS_PRELOAD_ENDUNGEN = Object.freeze(["dev", "app", "page", "new", "day", "foo", "ing", "meme", "mov", "zip", "phd", "prof", "esq", "rsvp", "boo", "dad"]);
export function hstsVorgeladen(url) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return HSTS_PRELOAD_ENDUNGEN.includes(h.split(".").pop());
  } catch {
    return false;
  }
}

/* Texte für Befunde und vorbereitete Lösungen (Cloudflare-Webseite mit statischen Dateien) */
export const BEFUND = {
  // ab 1.5.2 fachlich getrennt: HSTS (Browser merken sich „nur HTTPS“) ist etwas anderes als die Umleitung http → https
  kein_hsts: "HSTS fehlt (Kopfzeile Strict-Transport-Security): Browser merken sich nicht, die Seite nur über HTTPS aufzurufen",
  kein_nosniff: "Schutz vor falsch erkannten Dateitypen fehlt (X-Content-Type-Options: nosniff)",
  kein_rahmenschutz: "Seite kann in fremde Seiten eingebettet werden (Clickjacking-Schutz fehlt)",
  keine_referrer_policy: "Weitergabe der Herkunftsadresse nicht begrenzt (Referrer-Policy fehlt)",
  keine_csp: "Keine Content-Security-Policy (begrenzt eingeschleuste Skripte)",
  http_ohne_weiterleitung: "http:// wird nicht auf https:// umgeleitet",
  gemischte_inhalte: "Unverschlüsselte Inhalte (http://) auf der HTTPS-Seite",
  kein_titel: "Seitentitel fehlt",
  titel_laenge: "Seitentitel zu kurz oder zu lang (empfohlen 10–65 Zeichen)",
  keine_beschreibung: "Beschreibung für Suchmaschinen fehlt (meta description)",
  beschreibung_laenge: "Beschreibung zu kurz oder zu lang (empfohlen 50–160 Zeichen)",
  keine_sprache: "Sprache der Seite nicht angegeben (<html lang>)",
  kein_viewport: "Darstellung auf Smartphones nicht festgelegt (meta viewport)",
  keine_kanonische_adresse: "Keine Hauptadresse angegeben (link rel=canonical) – hilft beim Domainwechsel gegen doppelte Inhalte",
  bilder_ohne_alt: "Bilder ohne Beschreibung (alt-Text) – Barrierefreiheit und Suchmaschinen",
  keine_vorschau_daten: "Keine Vorschau-Daten für geteilte Links (og:title, og:image)",
  keine_robots: "robots.txt fehlt",
  keine_sitemap: "sitemap.xml fehlt – erleichtert Suchmaschinen das Finden aller Seiten",
  seite_gross: "Startseite sehr groß (über 1,5 MB HTML)",
};
export const HEADERS_VORSCHLAG = [
  "/*",
  "  Strict-Transport-Security: max-age=31536000",
  "  X-Content-Type-Options: nosniff",
  "  X-Frame-Options: DENY",
  "  Referrer-Policy: strict-origin-when-cross-origin",
  "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
  "  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
].join("\n");

/* ab 1.5.2: Anbieter der Webseite aus den Antwort-Kopfzeilen (nur Hinweis für die passende Lösung, kein Fakt über Verträge) */
export function webAnbieterAusKopf(h = {}) {
  const server = String(h.server || "");
  if (/squarespace/i.test(server)) return "Squarespace";
  if (/github/i.test(server)) return "GitHub Pages";
  if (/cloudflare/i.test(server) || h["cf-ray"]) return "Cloudflare";
  return null;
}
/* ab 1.5.2: Lösung je Anbieter – „_headers“ gilt NUR für Cloudflare Pages bzw. Workers mit statischen Dateien, nicht für
   jede Seite hinter Cloudflare und nicht für Squarespace oder GitHub Pages. Unbekannter Anbieter → Varianten nennen. */
export function webLoesung(anbieter, codes) {
  const hsts = codes.includes("kein_hsts"),
    umleitung = codes.includes("http_ohne_weiterleitung"),
    kopf = codes.filter((x) => x !== "kein_hsts" && x !== "http_ohne_weiterleitung" && x !== "gemischte_inhalte");
  const L = [];
  if (anbieter === "Squarespace") {
    if (umleitung || hsts) L.push("Squarespace: unter Einstellungen › Website › SSL „Sicher“ wählen (leitet http auf https um)" + (hsts ? " und „HSTS Secure“ einschalten (setzt Strict-Transport-Security)" : "") + ".");
    if (kopf.length) L.push("Eigene Sicherheits-Kopfzeilen (" + kopf.length + ") lassen sich bei Squarespace nicht setzen – eine „_headers“-Datei wirkt dort nicht. Möglich wäre nur ein vorgeschalteter Dienst (DNS-Änderung, Entscheidung des Gründers) oder das Restrisiko bewusst zu akzeptieren.");
  } else if (anbieter === "GitHub Pages") {
    if (umleitung || hsts) L.push("GitHub Pages: in den Repository-Einstellungen › Pages „Enforce HTTPS“ einschalten (Umleitung; HSTS setzt GitHub für eigene Domains nicht in jedem Fall).");
    if (kopf.length) L.push("Eigene Kopfzeilen sind bei GitHub Pages nicht möglich; eine Content-Security-Policy nur als <meta>-Angabe im HTML (ohne frame-ancestors).");
  } else {
    const vor = anbieter === "Cloudflare" ? "Die Seite läuft über Cloudflare. " : "Anbieter nicht sicher erkannt – passende Variante wählen. ";
    L.push(vor + "Nur bei Cloudflare Pages oder einem Worker mit statischen Dateien: Datei „_headers“ im Hauptordner der Webseite mit\n" + HEADERS_VORSCHLAG + "\nAndere Seiten hinter Cloudflare: Regeln zum Ändern der Antwort-Kopfzeilen (Rules › Transform Rules) bzw. HSTS unter SSL/TLS › Edge-Zertifikate.");
    if (umleitung) L.push("Umleitung http → https: „Always Use HTTPS“ (Cloudflare) bzw. Einstellung des Anbieters. HSTS allein ersetzt die Umleitung nicht.");
  }
  if (codes.includes("gemischte_inhalte")) L.push("Unverschlüsselte Inhalte: die http://-Verweise in der Seite auf https:// ändern.");
  return L.join("\n");
}

/* Ablauf: höchstens 4 + maxLinks GET-Abrufe pro Tag. probe(c,url,init) liefert {ok,status,text,headers,url,location}. */
export async function webPruefung(c, ziel, { probe, createItem, resolveIdem, eigeneDomains = [] }) {
  const start = await probe(c, ziel.url, { redirect: "follow", kopf: true });
  if (!start.ok) return { ok: true, text: "Webseite nicht erreichbar – Prüfung übersprungen (Erreichbarkeit meldet die Störung)" };
  const basis = start.url || ziel.url;
  const o = new URL(basis);
  const http = await probe(c, "http://" + o.host + "/", { redirect: "manual", kopf: true });
  const robots = (await probe(c, o.origin + "/robots.txt", { redirect: "follow" })).status || 0;
  const sitemap = (await probe(c, o.origin + "/sitemap.xml", { redirect: "follow" })).status || 0;
  const links = [];
  for (const l of interneLinks(start.text || "", basis)) links.push({ url: l, status: (await probe(c, l, { redirect: "follow" })).status || 0 });
  const a = analysiereSeite({ url: basis, start, http: http.status ? http : null, robots, sitemap, links, eigeneDomains });
  const k = ziel.key;
  const vorher = ((await c.store.getMeta("webpruefung:" + k)) || { v: null }).v;
  await c.store.putMeta("webpruefung:" + k, { at: c.now, url: ziel.url, anbieter: webAnbieterAusKopf(start.headers || {}), sicherheit: a.sicherheit, abgedeckt: a.abgedeckt, inhalt: a.inhalt, technik: a.technik, defekt: a.defekt, links: links.length, bytes: a.bytes, hauptadresse: a.hauptadresse });
  // ab 1.5.1: Haben sich die Befunde geändert, wird der offene Sammel-Vorgang erledigt und mit aktuellem Stand neu angelegt
  // (sonst bliebe ein veralteter Titel/Inhalt stehen); gleiche Befunde → kein neuer Vorgang
  const gleich = (x, y) => JSON.stringify([...(x || [])].sort()) === JSON.stringify([...(y || [])].sort());
  const geaendert = (feld, neu) => vorher && !gleich(vorher[feld], neu);
  const liste = (codes) => codes.map((x) => "• " + BEFUND[x]).join("\n");
  // Defekte interne Links: technische Störung (zählt zum Gesundheitscheck)
  const il = "gesundheit:web_links:" + k;
  if (a.defekt.length) await createItem(c, { area: "technik", titel: "Defekte Links auf der Webseite: " + ziel.name, detail: a.defekt.map((d) => d.pfad + " (HTTP " + d.status + ")").join(", ") + ". Empfehlung: Datei ergänzen oder Link in der Seite korrigieren. Der Agent ändert die Webseite nicht.", sev: 2, idem: il, action: { type: "hinweis" } });
  else await resolveIdem(c, il, "alle geprüften Links wieder erreichbar");
  // Sicherheit: Vorschlag mit vorbereiteter Lösung (kein Störungsfall – Webseite funktioniert)
  const is = "web_pruefung:sicherheit:" + k;
  if (a.sicherheit.length && (geaendert("sicherheit", a.sicherheit) || geaendert("abgedeckt", a.abgedeckt))) await resolveIdem(c, is, "Befunde geändert – aktualisierter Vorgang");
  const anbieter = webAnbieterAusKopf(start.headers || {});
  const abgedecktText = a.abgedeckt.length ? "\nKein Risiko für Besucher, durch die Browser-Vorgabe für die Endung ." + new URL(basis).hostname.split(".").pop() + " abgedeckt (HSTS-Preload, Browser verwenden immer HTTPS): " + a.abgedeckt.map((x) => BEFUND[x]).join("; ") + ". Nach einem Wechsel auf eine eigene Domain wird das erneut geprüft." : "";
  if (a.sicherheit.length) await createItem(c, { area: "technik", titel: "Sicherheit der Webseite verbessern: " + ziel.name + " (" + a.sicherheit.length + ")", detail: liste(a.sicherheit) + abgedecktText + "\nGemeinsame Ursache: Die Webseite sendet keine bzw. zu wenige Sicherheits-Kopfzeilen.\nVorbereitete Lösung" + (anbieter ? " (Anbieter laut Kopfzeile: " + anbieter + ")" : "") + ":\n" + webLoesung(anbieter, a.sicherheit) + "\nAnleitung: docs/WEBSEITE.md. Der Agent ändert die Webseite nicht.", sev: 1, idem: is, action: { type: "hinweis" } });
  else await resolveIdem(c, is, "Sicherheits-Kopfzeilen vorhanden");
  // Inhalt/Auffindbarkeit/Größe: Verbesserungsvorschläge
  const iv = "web_pruefung:inhalt:" + k;
  const vorschlaege = [...a.inhalt, ...a.technik];
  if (vorschlaege.length && (geaendert("inhalt", a.inhalt) || geaendert("technik", a.technik))) await resolveIdem(c, iv, "Vorschläge geändert – aktualisierter Vorgang");
  if (vorschlaege.length) await createItem(c, { area: "webseite", titel: "Verbesserungsvorschläge Webseite: " + ziel.name + " (" + vorschlaege.length + ")", detail: liste(vorschlaege) + "\nUmsetzung durch den Gründer; Vorlagen in docs/WEBSEITE.md. Der Agent ändert die Webseite nicht.", sev: 1, idem: iv, action: { type: "hinweis" } });
  else await resolveIdem(c, iv, "keine offenen Vorschläge");
  // Domainwechsel erkannt (Seite nennt andere Hauptadresse) – nur Vorschlag, die Adresse ändert allein der Gründer
  if (a.hauptadresse)
    await createItem(c, { area: "technik", titel: "Domainwechsel erkannt? " + ziel.name + " nennt " + str(a.hauptadresse.host, 60) + " als Hauptadresse", detail: (a.hauptadresse.eigen ? "Die Domain gehört zu den eigenen Domains. " : "Achtung: Diese Domain steht nicht in der Liste der eigenen Domains. ") + "Falls der Wechsel abgeschlossen ist: in der App unter „Hintergrund-Agent › Webseite“ die Adresse " + str(a.hauptadresse.url, 80) + " übernehmen (Verlauf und Messwerte bleiben erhalten). Der Agent ändert weder Domain noch DNS.", sev: 1, idem: "web_domain:" + k + ":" + a.hauptadresse.host, action: { type: "hinweis" } });
  return { ok: true, text: "Webseiten-Prüfung: " + a.sicherheit.length + " Sicherheits-, " + vorschlaege.length + " Inhaltshinweise, " + a.defekt.length + " defekte Links (" + links.length + " geprüft)" };
}
