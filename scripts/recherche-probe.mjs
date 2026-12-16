#!/usr/bin/env node
/* Recherche-Probe (ab 2.48): prüft die eigene Internetrecherche (server/recherche.mjs) gegen die ECHTEN Quellen –
   Wikidata, Eurostat, EZB, OpenStreetMap/Overpass. Läuft in GitHub Actions ohne jedes Recht (permissions: {}), weil die
   Entwicklungsumgebung diese Adressen nicht erreicht.

   Gesendet werden ausschließlich: ein neutraler Referenzort (Standard „Heidelberg“ – bewusst NICHT die Startregion,
   keine Unternehmensdaten), daraus abgeleitete Koordinaten/NUTS-Kennung und feste Kennzahlen-Abfragen (EZB). Keine
   Kunden-, Geschäfts- oder Zugangsdaten. Höchstens 8 Abrufe.

   Ausgabe: Bericht je Quelle (erreichbar, Dauer, Stand/Aktualität, Werte, Kennzeichnung, Lizenz) und Plausibilitätsprüfungen
   gegen bekannte Größenordnungen. Ergebnis 0 = alle Quellen liefern plausible, gekennzeichnete Werte.
   Aufruf: node scripts/recherche-probe.mjs [Ort] */
import { appendFileSync } from "node:fs";
import { ortsprofil, wirtschaftslage, QUELLEN, RECHERCHE_UA } from "../server/recherche.mjs";

export function plausibel(profil, wirtschaft, jetzt = new Date()) {
  const P = [];
  const finde = (re) => profil.befunde.find((b) => re.test(b.text));
  const zahlAus = (t) => Number(String(t).replace(/^[^:]*:\s*/, "").match(/[\d.]+/)[0].replace(/\./g, ""));
  const jahr = jetzt.getUTCFullYear();
  const e = finde(/^Einwohner:/);
  P.push(["Wikidata: Einwohnerzahl vorhanden und plausibel (10 000 – 5 000 000)", !!e && zahlAus(e.text) > 1e4 && zahlAus(e.text) < 5e6, e ? e.text : "fehlt"]);
  P.push(["Wikidata: Stichtag höchstens 6 Jahre alt", !!(e && e.stand && Number(e.stand.slice(0, 4)) >= jahr - 6), e ? "Stand " + (e.stand || "ohne") : "–"]);
  const f = finde(/^Fläche:/);
  P.push(["Wikidata: Fläche vorhanden (1 – 1000 km²)", !!f && parseFloat(f.text.replace(/^Fläche:\s*/, "").replace(/\./g, "").replace(",", ".")) > 1 && parseFloat(f.text.replace(/^Fläche:\s*/, "").replace(/\./g, "").replace(",", ".")) < 1000, f ? f.text : "fehlt"]);
  const eu = finde(/^Bevölkerung der Region/);
  P.push(["Eurostat: Bevölkerung der NUTS-3-Region mit Stand", !!eu && !!eu.stand, eu ? eu.text : "fehlt"]);
  P.push(["Eurostat: Stand höchstens 4 Jahre alt", !!(eu && eu.stand && Number(eu.stand.slice(0, 4)) >= jahr - 4), eu ? eu.stand : "–"]);
  // NUTS 3 = Kreis bzw. kreisfreie Stadt: mindestens so groß wie der Ort (kleine Abweichung durch Stichtage), höchstens 20-fach
  if (e && eu) P.push(["Eurostat-Region passt zum Ort (Kreis ≥ Gemeinde, höchstens 20-fach)", zahlAus(eu.text) / zahlAus(e.text) >= 0.9 && zahlAus(eu.text) / zahlAus(e.text) <= 20, zahlAus(e.text) + " / " + zahlAus(eu.text)]);
  const osm = profil.befunde.filter((b) => b.quelle === "osm");
  P.push(["OpenStreetMap: Zählungen geliefert und als Annahme gekennzeichnet", osm.length >= 2 && osm.every((b) => b.kategorie === "annahme"), osm.map((b) => b.text.replace(/ im Umkreis.*$/, "")).join("; ") || "fehlt"]);
  const inf = wirtschaft.befunde.find((b) => /Inflation|HVPI/i.test(b.text));
  const zins = wirtschaft.befunde.find((b) => /Einlage|Zins/i.test(b.text));
  const wert = (b) => parseFloat(String(b.text).split(":").pop().replace(/\(.*$/, "").replace(",", "."));
  P.push(["EZB: Inflation Deutschland mit Zeitraum (−2 … 15 %)", !!inf && !!inf.stand && wert(inf) > -2 && wert(inf) < 15, inf ? inf.text : "fehlt"]);
  P.push(["EZB: Einlagezins mit Zeitraum (−1 … 10 %)", !!zins && !!zins.stand && wert(zins) > -1 && wert(zins) < 10, zins ? zins.text : "fehlt"]);
  P.push(["EZB: Zeitraum höchstens 3 Monate alt", !!(inf && inf.stand && Date.parse(inf.stand.length === 7 ? inf.stand + "-01" : inf.stand) > jetzt.getTime() - 100 * 864e5), inf ? inf.stand : "–"]);
  P.push(["Jeder Befund gekennzeichnet (fakt/annahme/prognose/nicht_ueberpruefbar)", [...profil.befunde, ...wirtschaft.befunde].every((b) => ["fakt", "annahme", "prognose", "nicht_ueberpruefbar"].includes(b.kategorie)), ""]);
  P.push(["Jede Tatsache mit Stand oder überprüfbarer Abrufadresse", [...profil.befunde, ...wirtschaft.befunde].filter((b) => b.kategorie === "fakt").every((b) => b.stand || b.url), ""]);
  P.push(["Keine verdächtigen Fremdtexte (Injektionsschutz)", !profil.verdaechtig, String(profil.verdaechtig || 0)]);
  return P;
}

const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli) {
  const ort = process.argv[2] || "Heidelberg";
  const abrufe = [];
  const fetchFn = async (url, init) => {
    const t0 = Date.now();
    try {
      const r = await fetch(url, init);
      abrufe.push({ host: new URL(url).hostname, status: r.status, ms: Date.now() - t0 });
      return r;
    } catch (e) {
      abrufe.push({ host: new URL(url).hostname, status: "Fehler " + String((e && e.name) || e).slice(0, 30), ms: Date.now() - t0 });
      throw e;
    }
  };
  let n = 0;
  const zaehler = async () => (++n > 8 ? { ok: false, grund: "Probe: höchstens 8 Abrufe" } : { ok: true });
  const profil = await ortsprofil(ort, { fetchFn, zaehler, kategorien: ["cafe", "gemeinschaftszentrum"] });
  const wirtschaft = await wirtschaftslage({ fetchFn, zaehler });
  const P = plausibel(profil, wirtschaft);
  // Diagnose bei veralteter EZB-Reihe: welche HVPI-Reihen für Deutschland haben aktuelle Werte? (nur Lesen, 1 Abruf)
  const diag = [];
  if (P.some(([n2, ok]) => /EZB: Zeitraum/.test(n2) && !ok)) {
    try {
      const u = "https://data-api.ecb.europa.eu/service/data/ICP/M.DE.N..4.ANR?format=jsondata&lastNObservations=1&detail=dataonly";
      const r = await fetch(u, { headers: { accept: "application/json", "user-agent": RECHERCHE_UA } });
      abrufe.push({ host: "data-api.ecb.europa.eu (Diagnose)", status: r.status, ms: 0 });
      const j = await r.json();
      const dims = j.structure.dimensions.series;
      const zeit = j.structure.dimensions.observation[0].values;
      const reihen = Object.entries(j.dataSets[0].series).map(([k, v]) => {
        const teile = k.split(":").map((i, d) => dims[d].values[Number(i)].id);
        const o = Object.keys(v.observations)[0];
        return { key: teile.join("."), zeit: zeit[Number(o)].id, wert: v.observations[o][0] };
      });
      const neu = reihen.map((x) => x.zeit).sort().pop();
      diag.push("Neuester Zeitraum aller HVPI-Reihen DE: " + neu + " (" + reihen.length + " Reihen)");
      for (const x of reihen.filter((x) => x.zeit === neu && /^(M\.DE\.N\.)?(000000|TOTAL|CP00|_T|00)/i.test(x.key.split(".")[3] || "")).slice(0, 10)) diag.push("- " + x.key + ": " + x.wert + " (" + x.zeit + ")");
      if (diag.length === 1) for (const x of reihen.filter((x) => x.zeit === neu).slice(0, 15)) diag.push("- " + x.key + ": " + x.wert + " (" + x.zeit + ")");
    } catch (e) {
      diag.push("Diagnose nicht möglich: " + String((e && e.message) || e).slice(0, 80));
    }
  }
  const z = ["## Recherche-Probe gegen die echten Quellen (Referenzort: " + ort + ")", "", "Absender: `" + RECHERCHE_UA + "`", "", "### Abrufe", ...abrufe.map((a) => "- " + a.host + ": " + a.status + " in " + a.ms + " ms"), "", "### Befunde", ...[...profil.befunde, ...wirtschaft.befunde].map((b) => "- [" + b.kategorie + "] " + b.text + (b.stand ? " · Stand " + b.stand : "")), "", "### Fehler", ...(profil.fehler.concat(wirtschaft.fehler).map((f) => "- " + f) || []), "", "### Quellen und Lizenzen", ...[...profil.quellen, ...wirtschaft.quellen].map((q) => "- " + q.quelle + " – " + (q.lizenz || "?") + " – " + q.url), "", "### Prüfungen", ...P.map(([n2, ok, d]) => (ok ? "✓ " : "✗ ") + n2 + (d ? " – " + d : "")), ...(diag.length ? ["", "### Diagnose EZB-Reihen", ...diag] : []), "", "Nicht verfügbar (bewusst): " + Object.values(QUELLEN).filter((q) => !q.verfuegbar).map((q) => q.name).join(", ")];
  const s = z.join("\n");
  console.log(s);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n");
  process.exit(P.every((p) => p[1]) ? 0 : 1);
}
