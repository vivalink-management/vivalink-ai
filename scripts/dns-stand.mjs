#!/usr/bin/env node
// DNS-Stand einer Domain vor und nach dem Domainwechsel (Squarespace → Cloudflare) – ausschließlich lesend.
// Fragt öffentliche DNS-Einträge über DNS-over-HTTPS ab (Cloudflare-Resolver, kostenlos, nur GET, ohne Zugang).
// Zweck: belegen, dass die E-Mail von Google Workspace beim Wechsel weiter funktioniert (MX, SPF, DKIM, DMARC und
// Google-Bestätigung unverändert) und dass Webseite (www) danach auf den neuen Anbieter zeigt.
// Ausgabe ohne Einträge im Klartext: je Eintragsart Anzahl und Prüfsumme plus Ja/Nein-Merkmale (z. B. „Google-MX
// vorhanden“). DNS-Einträge sind zwar öffentlich, das öffentliche Repository und seine Protokolle sollen sie trotzdem
// nicht sammeln.
// Aufruf:
//   node scripts/dns-stand.mjs vivalink.me > vorher.json
//   … Wechsel (nur durch den Gründer, nach Freigabe) …
//   node scripts/dns-stand.mjs vivalink.me --vergleich vorher.json
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

export const RESOLVER = "https://cloudflare-dns.com/dns-query";
// Was für die E-Mail unverändert bleiben muss (Name relativ zur Domain, Eintragsart)
export const EMAIL = Object.freeze([
  ["", "MX"],
  ["", "TXT"], // SPF und Google-Bestätigung
  ["google._domainkey", "TXT"], // DKIM von Google Workspace (Standard-Selektor „google“)
  ["_dmarc", "TXT"],
  // Brevo (Newsletter/Versand über Brevo): zwei DKIM-CNAME-Einträge (Standard-Selektoren brevo1/brevo2) und die
  // Bestätigung „brevo-code:…“ (im TXT von @). Die CNAME-Einträge dürfen bei Cloudflare NICHT über den Proxy laufen
  // (graue Wolke); sonst antwortet DNS mit A statt CNAME, die Prüfsumme ändert sich und die Prüfung schlägt an.
  ["brevo1._domainkey", "CNAME"],
  ["brevo2._domainkey", "CNAME"],
]);
// Was sich beim Wechsel ändern darf bzw. soll
export const WEB = Object.freeze([
  ["", "NS"],
  ["", "A"],
  ["www", "CNAME"],
  ["www", "A"],
]);
const TYP = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, DS: 43 };
const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const hash = (werte) => createHash("sha256").update(werte.join("\n")).digest("hex").slice(0, 16);
const norm = (typ, d) => (typ === "TXT" ? d.replace(/"\s*"/g, "").replace(/^"|"$/g, "") : d.toLowerCase().replace(/\.$/, ""));

export async function frage({ fetchFn = fetch, name, typ }) {
  const r = await fetchFn(RESOLVER + "?name=" + encodeURIComponent(name) + "&type=" + typ, { method: "GET", headers: { accept: "application/dns-json" } });
  if (!r.ok) return { fehler: "HTTP " + r.status };
  const j = await r.json();
  if (j.Status !== 0 && j.Status !== 3) return { fehler: "DNS-Status " + j.Status };
  return { werte: (j.Answer || []).filter((a) => a.type === TYP[typ]).map((a) => norm(typ, String(a.data))).sort() };
}

export async function erfasse({ fetchFn = fetch, domain }) {
  if (!DOMAIN_RE.test(String(domain || ""))) throw new Error("ungültige Domain");
  const out = { domain, eintraege: {}, merkmale: {} };
  const roh = {};
  for (const [sub, typ] of [...EMAIL, ...WEB, ["", "DS"]]) {
    const name = sub ? sub + "." + domain : domain;
    const key = (sub || "@") + " " + typ;
    const r = await frage({ fetchFn, name, typ });
    roh[key] = r.werte || [];
    out.eintraege[key] = r.fehler ? { fehler: r.fehler } : { anzahl: r.werte.length, pruefsumme: hash(r.werte) };
  }
  const txt = roh["@ TXT"];
  out.merkmale = {
    googleMx: roh["@ MX"].some((v) => /(^|\s)(aspmx\.l\.google\.com|alt\d\.aspmx\.l\.google\.com|aspmx\d\.googlemail\.com|smtp\.google\.com)$/.test(v)),
    fremdeMx: roh["@ MX"].some((v) => !/google(mail)?\.com$/.test(v)),
    spfMitGoogle: txt.some((v) => /^v=spf1\b/i.test(v) && /include:_spf\.google\.com/i.test(v)),
    spfAnzahl: txt.filter((v) => /^v=spf1\b/i.test(v)).length, // mehr als 1 SPF-Eintrag ist ein Fehler
    googleBestaetigung: txt.some((v) => /^google-site-verification=/.test(v)),
    dkim: roh["google._domainkey TXT"].some((v) => /^v=DKIM1/i.test(v)),
    dmarc: roh["_dmarc TXT"].some((v) => /^v=DMARC1/i.test(v)),
    nsCloudflare: roh["@ NS"].length > 0 && roh["@ NS"].every((v) => v.endsWith(".ns.cloudflare.com")),
    nsAnzahl: roh["@ NS"].length,
    brevoBestaetigung: txt.some((v) => /^brevo-code:/i.test(v)),
    brevoDkim: ["brevo1._domainkey CNAME", "brevo2._domainkey CNAME"].filter((k) => roh[k].some((v) => /(^|\.)brevo\.com$/.test(v))).length,
    // DNSSEC: DS-Eintrag in der übergeordneten Zone. Beim Nameserver-Wechsel muss er fehlen (sonst SERVFAIL).
    dnssec: roh["@ DS"].length > 0,
  };
  return out;
}

export function vergleiche(vorher, nachher) {
  const befunde = [];
  const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [sub, typ] of EMAIL) {
    const k = (sub || "@") + " " + typ;
    befunde.push({ name: "E-Mail: " + k + " unverändert", bestanden: !vorher.eintraege[k]?.fehler && gleich(vorher.eintraege[k], nachher.eintraege[k]), wichtig: true });
  }
  const m = nachher.merkmale || {};
  befunde.push({ name: "Google-MX vorhanden, keine fremden MX", bestanden: m.googleMx === true && m.fremdeMx === false, wichtig: true });
  befunde.push({ name: "genau ein SPF-Eintrag mit Google", bestanden: m.spfMitGoogle === true && m.spfAnzahl === 1, wichtig: true });
  befunde.push({ name: "DKIM vorhanden", bestanden: m.dkim === (vorher.merkmale || {}).dkim, wichtig: true, detail: m.dkim ? "" : "kein DKIM-Eintrag (vorher: " + (vorher.merkmale || {}).dkim + ")" });
  befunde.push({ name: "DMARC vorhanden", bestanden: m.dmarc === (vorher.merkmale || {}).dmarc, wichtig: true });
  befunde.push({ name: "Google-Bestätigung erhalten", bestanden: m.googleBestaetigung === (vorher.merkmale || {}).googleBestaetigung, wichtig: true });
  befunde.push({ name: "Brevo-DKIM (2 Einträge) erhalten", bestanden: m.brevoDkim === (vorher.merkmale || {}).brevoDkim, wichtig: true, detail: m.brevoDkim === (vorher.merkmale || {}).brevoDkim ? "" : "vorher " + (vorher.merkmale || {}).brevoDkim + ", jetzt " + m.brevoDkim + " (Proxy bei Cloudflare aus?)" });
  befunde.push({ name: "Brevo-Bestätigung erhalten", bestanden: m.brevoBestaetigung === (vorher.merkmale || {}).brevoBestaetigung, wichtig: true });
  // nur Hinweise: was sich beim Wechsel ändern soll
  befunde.push({ name: "DNSSEC aus (kein DS-Eintrag) – Voraussetzung für den Nameserver-Wechsel", bestanden: m.dnssec === false, hinweis: true });
  befunde.push({ name: "Nameserver bei Cloudflare", bestanden: m.nsCloudflare === true, hinweis: true });
  befunde.push({ name: "www geändert (zeigt auf den neuen Anbieter)", bestanden: !gleich(vorher.eintraege["www CNAME"], nachher.eintraege["www CNAME"]) || !gleich(vorher.eintraege["www A"], nachher.eintraege["www A"]), hinweis: true });
  return { emailUnveraendert: befunde.filter((b) => b.wichtig).every((b) => b.bestanden), befunde };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const domain = process.argv[2];
  const i = process.argv.indexOf("--vergleich");
  const jetzt = await erfasse({ domain });
  if (i < 0) console.log(JSON.stringify(jetzt, null, 2));
  else {
    const r = vergleiche(JSON.parse(readFileSync(process.argv[i + 1], "utf8")), jetzt);
    for (const b of r.befunde) console.log((b.bestanden ? "✓ " : b.hinweis ? "… " : "✗ ") + b.name + (b.detail ? " – " + b.detail : ""));
    console.log(r.emailUnveraendert ? "Ergebnis: E-Mail-Einträge unverändert." : "Ergebnis: ABWEICHUNG bei E-Mail-Einträgen – sofort prüfen (docs/DOMAINWECHSEL.md, Rückweg).");
    process.exit(r.emailUnveraendert ? 0 : 1);
  }
}
