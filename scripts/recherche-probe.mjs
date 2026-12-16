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
  P.push(["Eurostat: Inflation Deutschland (HVPI) mit Zeitraum (−2 … 15 %), als Fakt gekennzeichnet", !!inf && !!inf.stand && inf.kategorie === "fakt" && wert(inf) > -2 && wert(inf) < 15, inf ? inf.text : "fehlt"]);
  P.push(["EZB: Einlagezins mit Zeitraum (−1 … 10 %), als Fakt gekennzeichnet", !!zins && !!zins.stand && zins.kategorie === "fakt" && wert(zins) > -1 && wert(zins) < 10, zins ? zins.text : "fehlt"]);
  P.push(["Inflation: Zeitraum höchstens 3 Monate alt", !!(inf && inf.stand && Date.parse(inf.stand.length === 7 ? inf.stand + "-01" : inf.stand) > jetzt.getTime() - 100 * 864e5), inf ? inf.stand : "–"]);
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
  // Diagnose (nur Lesen, wenige Abrufe): bei veralteter Inflationsreihe oder ausgefallenem OpenStreetMap Ersatzkandidaten prüfen
  const diag = [];
  const kandidat = async (name, url, lesen, init = {}) => {
    const t0 = Date.now();
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(url, { ...init, signal: ctl.signal, headers: { accept: "application/json", "user-agent": RECHERCHE_UA, ...(init.headers || {}) } });
      const t = await r.text();
      let erg = "";
      try {
        erg = r.ok ? lesen(t) : t.slice(0, 120).replace(/\s+/g, " ");
      } catch (e) {
        erg = "unlesbar: " + t.slice(0, 120).replace(/\s+/g, " ");
      }
      diag.push("- " + name + ": HTTP " + r.status + " in " + (Date.now() - t0) + " ms – " + erg);
    } catch (e) {
      diag.push("- " + name + ": " + String((e && e.name) || e).slice(0, 40) + " nach " + (Date.now() - t0) + " ms");
    } finally {
      clearTimeout(tm);
    }
  };
  const ecbLetzte = (t) => {
    const j = JSON.parse(t);
    const zeit = j.structure.dimensions.observation[0].values;
    const s0 = Object.values(j.dataSets[0].series)[0];
    const o = Object.keys(s0.observations).sort((x, y) => y - x)[0];
    return zeit[Number(o)].id + " = " + s0.observations[o][0];
  };
  const esLetzte = (t) => {
    const j = JSON.parse(t);
    const idx = Object.entries(j.dimension.time.category.index).sort((x, y) => y[1] - x[1]);
    for (const [z, i] of idx) if (j.value[String(i)] != null) return z + " = " + j.value[String(i)] + " (aktualisiert " + j.updated + ")";
    return "keine Werte";
  };
  if (P.some(([n2, ok]) => /Inflation: Zeitraum/.test(n2) && !ok)) {
    diag.push("Inflation (Ersatzkandidaten):");
    await kandidat("EZB ICP Euroraum", "https://data-api.ecb.europa.eu/service/data/ICP/M.U2.N.000000.4.ANR?format=jsondata&lastNObservations=1", ecbLetzte);
    await kandidat("Eurostat prc_hicp_manr DE CP00", "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_manr?format=JSON&lang=DE&geo=DE&coicop=CP00&lastTimePeriod=1", esLetzte);
    await kandidat("Eurostat prc_hicp_minr DE TOTAL", "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?format=JSON&lang=DE&geo=DE&lastTimePeriod=1", (t) => {
      const j = JSON.parse(t);
      const kat = (d) => Object.keys((j.dimension[d] && j.dimension[d].category.index) || {}).slice(0, 12).join("/");
      return esLetzte(t) + " · Dimensionen " + Object.keys(j.dimension).join(",") + " · unit " + kat("unit") + " · coicop18 " + kat("coicop18");
    });
    await kandidat("Eurostat prc_hicp_minr DE TOTAL RCH_A", "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?format=JSON&lang=DE&geo=DE&coicop18=TOTAL&unit=RCH_A&lastTimePeriod=1", esLetzte);
    await kandidat("Eurostat prc_hicp_manr DE TOTAL (coicop18)", "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_manr?format=JSON&lang=DE&geo=DE&coicop18=TOTAL&lastTimePeriod=1", esLetzte);
    await kandidat("Eurostat prc_hicp_mmor DE CP00", "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_mmor?format=JSON&lang=DE&geo=DE&coicop=CP00&lastTimePeriod=1", esLetzte);
  }
  if (P.some(([n2, ok]) => /OpenStreetMap/.test(n2) && !ok)) {
    diag.push("OpenStreetMap (Ersatzkandidaten, gleiche Zählabfrage, nur Lesen):");
    await kandidat("overpass-api.de Status", "https://overpass-api.de/api/status", (t) => t.split("\n").slice(0, 4).join(" | "), { headers: { accept: "text/plain" } });
    const q = "data=" + encodeURIComponent('[out:json][timeout:15];nwr["amenity"="cafe"](around:2000,49.4093,8.6943);out count;');
    for (const h of ["overpass.kumi.systems", "overpass.private.coffee", "maps.mail.ru"]) {
      const pfad = h === "maps.mail.ru" ? "/osm/tools/overpass/api/interpreter" : "/api/interpreter";
      await kandidat(h, "https://" + h + pfad, (t) => "Anzahl " + JSON.parse(t).elements[0].tags.total, { method: "POST", body: q, headers: { "content-type": "application/x-www-form-urlencoded" } });
    }
  }
  const z = ["## Recherche-Probe gegen die echten Quellen (Referenzort: " + ort + ")", "", "Absender: `" + RECHERCHE_UA + "`", "", "### Abrufe", ...abrufe.map((a) => "- " + a.host + ": " + a.status + " in " + a.ms + " ms"), "", "### Befunde", ...[...profil.befunde, ...wirtschaft.befunde].map((b) => "- [" + b.kategorie + "] " + b.text + (b.stand ? " · Stand " + b.stand : "")), "", "### Fehler", ...(profil.fehler.concat(wirtschaft.fehler).map((f) => "- " + f) || []), "", "### Quellen und Lizenzen", ...[...profil.quellen, ...wirtschaft.quellen].map((q) => "- " + q.quelle + " – " + (q.lizenz || "?") + " – " + q.url), "", "### Prüfungen", ...P.map(([n2, ok, d]) => (ok ? "✓ " : "✗ ") + n2 + (d ? " – " + d : "")), ...(diag.length ? ["", "### Diagnose", ...diag] : []), "", "Nicht verfügbar (bewusst): " + Object.values(QUELLEN).filter((q) => !q.verfuegbar).map((q) => q.name).join(", ")];
  const s = z.join("\n");
  console.log(s);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n");
  process.exit(P.every((p) => p[1]) ? 0 : 1);
}
