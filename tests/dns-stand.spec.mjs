// Domainwechsel-Vorbereitung (scripts/dns-stand.mjs): nur lesende DNS-Abfragen, keine Einträge im Klartext in der
// Ausgabe; erkennt jede Änderung an den E-Mail-Einträgen (MX, SPF, DKIM, DMARC, Google-Bestätigung).
// Nur künstliche Domain (example.org) und künstliche Antworten.
import { test, expect } from "@playwright/test";
import { erfasse, vergleiche, RESOLVER } from "../scripts/dns-stand.mjs";

const D = "example.org";
function zone(o = {}) {
  const z = {
    [D + " MX"]: o.mx || ["1 smtp.google.com."],
    [D + " TXT"]: o.txt || ['"v=spf1 include:_spf.google.com include:spf.brevo.com ~all"', '"google-site-verification=TESTWERT"', '"brevo-code:TESTBREVO"'],
    ["brevo1._domainkey." + D + " CNAME"]: o.brevo1 ?? ["b1.example-org.dkim.brevo.com."],
    ["brevo2._domainkey." + D + " CNAME"]: o.brevo2 ?? ["b2.example-org.dkim.brevo.com."],
    [D + " DS"]: o.ds || [],
    ["google._domainkey." + D + " TXT"]: o.dkim ?? ['"v=DKIM1; k=rsa; p=TESTSCHLUESSEL"'],
    ["_dmarc." + D + " TXT"]: ['"v=DMARC1; p=none"'],
    [D + " NS"]: o.ns || ["ns1.registrar.example.", "ns2.registrar.example."],
    [D + " A"]: ["192.0.2.10"],
    ["www." + D + " CNAME"]: o.www || ["ext.registrar.example."],
    ["www." + D + " A"]: [],
  };
  const T = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, DS: 43 };
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, method: init.method });
    const u = new URL(url);
    const typ = u.searchParams.get("type");
    const werte = z[u.searchParams.get("name") + " " + typ] || [];
    return Response.json({ Status: 0, Answer: werte.map((data) => ({ type: T[typ], data })) });
  };
  f.calls = calls;
  return f;
}

test("Nur GET an den öffentlichen Resolver; Ausgabe ohne Einträge im Klartext", async () => {
  const f = zone();
  const s = await erfasse({ fetchFn: f, domain: D });
  expect(f.calls.every((c) => c.method === "GET" && c.url.startsWith(RESOLVER + "?"))).toBe(true);
  const txt = JSON.stringify(s);
  for (const geheim of ["TESTWERT", "TESTSCHLUESSEL", "TESTBREVO", "dkim.brevo.com", "smtp.google.com", "192.0.2.10", "spf1"]) expect(txt).not.toContain(geheim);
  expect(s.merkmale).toEqual({ googleMx: true, fremdeMx: false, spfMitGoogle: true, spfAnzahl: 1, googleBestaetigung: true, dkim: true, dmarc: true, nsCloudflare: false, nsAnzahl: 2, brevoBestaetigung: true, brevoDkim: 2, dnssec: false });
  await expect(erfasse({ fetchFn: f, domain: "x; rm -rf /" })).rejects.toThrow("ungültige Domain");
});

test("Wechsel richtig: Nameserver und www neu, E-Mail unverändert → bestanden", async () => {
  const vorher = await erfasse({ fetchFn: zone(), domain: D });
  const nachher = await erfasse({ fetchFn: zone({ ns: ["ada.ns.cloudflare.com.", "bob.ns.cloudflare.com."], www: ["vivalink-webseite.example."] }), domain: D });
  const r = vergleiche(vorher, nachher);
  expect(r.emailUnveraendert).toBe(true);
  expect(r.befunde.filter((b) => b.hinweis).every((b) => b.bestanden)).toBe(true);
});

test("Jeder Fehler an den E-Mail-Einträgen fällt auf", async () => {
  const vorher = await erfasse({ fetchFn: zone(), domain: D });
  for (const [o, name] of [
    [{ mx: [] }, "E-Mail: @ MX unverändert"],
    [{ mx: ["10 mx.registrar.example."] }, "Google-MX vorhanden, keine fremden MX"],
    [{ mx: ["1 smtp.google.com.", "10 mx.registrar.example."] }, "Google-MX vorhanden, keine fremden MX"],
    [{ txt: ['"google-site-verification=TESTWERT"'] }, "genau ein SPF-Eintrag mit Google"],
    [{ txt: ['"v=spf1 include:_spf.google.com ~all"', '"v=spf1 -all"', '"google-site-verification=TESTWERT"'] }, "genau ein SPF-Eintrag mit Google"],
    [{ txt: ['"v=spf1 include:_spf.google.com ~all"'] }, "Google-Bestätigung erhalten"],
    [{ dkim: [] }, "DKIM vorhanden"],
    // Brevo: fehlende oder über den Cloudflare-Proxy geleitete DKIM-Einträge (DNS liefert dann kein CNAME mehr)
    [{ brevo1: [] }, "Brevo-DKIM (2 Einträge) erhalten"],
    [{ brevo2: [] }, "Brevo-DKIM (2 Einträge) erhalten"],
    [{ txt: ['"v=spf1 include:_spf.google.com include:spf.brevo.com ~all"', '"google-site-verification=TESTWERT"'] }, "Brevo-Bestätigung erhalten"],
    // SPF ohne Brevo: Prüfsumme von @ TXT ändert sich
    [{ txt: ['"v=spf1 include:_spf.google.com ~all"', '"google-site-verification=TESTWERT"', '"brevo-code:TESTBREVO"'] }, "E-Mail: @ TXT unverändert"],
  ]) {
    const r = vergleiche(vorher, await erfasse({ fetchFn: zone(o), domain: D }));
    expect(r.emailUnveraendert, name).toBe(false);
    expect(r.befunde.find((b) => b.name === name).bestanden, name).toBe(false);
  }
});

test("DNSSEC: aktiver DS-Eintrag wird vor dem Nameserver-Wechsel als offener Punkt gemeldet", async () => {
  const vorher = await erfasse({ fetchFn: zone({ ds: ["12345 13 2 ABCDEF"] }), domain: D });
  expect(vorher.merkmale.dnssec).toBe(true);
  expect(JSON.stringify(vorher)).not.toContain("ABCDEF");
  const r = vergleiche(vorher, vorher);
  expect(r.befunde.find((b) => /DNSSEC aus/.test(b.name)).bestanden).toBe(false);
  expect(r.emailUnveraendert).toBe(true); // Hinweis, keine E-Mail-Abweichung
  const ohne = await erfasse({ fetchFn: zone(), domain: D });
  expect(vergleiche(ohne, ohne).befunde.find((b) => /DNSSEC aus/.test(b.name)).bestanden).toBe(true);
});
