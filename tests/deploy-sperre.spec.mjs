// Bereitstellungssperre (scripts/check-deploy.mjs): Begrenzung in der eigenen Software zusätzlich zu den Cloudflare-Rechten.
// Das Token-Recht „Workers Scripts · Edit“ gilt für alle Worker des Kontos; die Sperre verhindert, dass eine fehlerhafte
// oder manipulierte Konfiguration einen fremden Worker (z. B. der Webseite), Routen, Domains oder Datenbanken erreicht.
import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { pruefeKonfiguration, ERLAUBT } from "../scripts/check-deploy.mjs";

test.beforeEach(({}, info) => test.skip(info.project.name !== "chromium-desktop", "Prüflogik: einmal je Lauf"));
const dir = new URL("../server/", import.meta.url);
const echte = readdirSync(dir).filter((f) => f.endsWith(".toml")).map((f) => [f, readFileSync(new URL(f, dir), "utf8")]);
const agent = echte.find(([f]) => f === "agent-wrangler.toml")[1];

test("Die echten Konfigurationen bestehen; genau die drei eigenen Worker", () => {
  expect(echte.length).toBe(3);
  const namen = echte.map(([f, t]) => {
    const r = pruefeKonfiguration(t, f);
    expect(r.fehler, f).toEqual([]);
    return r.name;
  });
  expect(namen.sort()).toEqual(Object.keys(ERLAUBT).sort());
  expect(Object.isFrozen(ERLAUBT)).toBe(true);
});

test("Fremder Worker, Routen, Domains, Zonen, fremde Datenbanken, Bindungen, Stufen und Geheimnisse werden gesperrt", () => {
  const faelle = {
    "fremder Worker (Webseite)": agent.replace('name = "vivalink-agent"', 'name = "vivalink-website"'),
    "Route auf die Domain": agent + '\nroutes = [ { pattern = "vivalink.me/*", zone_name = "vivalink.me" } ]\n',
    "Routen-Tabelle": agent + '\n[[routes]]\npattern = "vivalink.me/*"\n',
    "eigene Domain": agent + "\n[[routes]]\ncustom_domain = true\n",
    "Zone": agent.replace("workers_dev = true", 'zone_id = "abc"\nworkers_dev = true'),
    "workers.dev aus": agent.replace("workers_dev = true", "workers_dev = false"),
    "Vorschauadressen an": agent.replace("preview_urls = false", "preview_urls = true"),
    "fremde Datenbank": agent.replace('database_name = "vivalink-agent"', 'database_name = "website-db"'),
    "KI-Bindung im Agenten": agent + '\n[ai]\nbinding = "AI"\n',
    "Speicher-Bindung": agent + '\n[[r2_buckets]]\nbinding = "B"\nbucket_name = "x"\n',
    "Dienst-Bindung": agent + '\n[[services]]\nbinding = "W"\nservice = "vivalink-website"\n',
    "Stufe 3 freigeschaltet": agent.replace('AGENT_MAX_STUFE = "2"', 'AGENT_MAX_STUFE = "3"'),
    "Stufe fehlt": agent.replace('AGENT_MAX_STUFE = "2"\n', ""),
    "fremde Herkunft": agent.replace('ALLOWED_ORIGIN = "https://vivalink-management.github.io"', 'ALLOWED_ORIGIN = "*"'),
    "anderer Einstieg": agent.replace('main = "agent-worker.js"', 'main = "website.js"'),
    "Geheimnis im Klartext": agent.replace("[vars]", '[vars]\nAPI_TOKEN = "abcdefghijklmnopqrstuvwxyz0123456789ABCD"'),
  };
  for (const [name, text] of Object.entries(faelle)) {
    const r = pruefeKonfiguration(text, "agent-wrangler.toml");
    expect(r.ok, name).toBe(false);
    expect(r.fehler.length, name).toBeGreaterThan(0);
  }
});

test("Die Sperre läuft in jedem Testlauf und in GitHub Actions", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  expect(pkg.scripts["check:deploy"]).toBe("node scripts/check-deploy.mjs");
  expect(pkg.scripts["test:local"]).toContain("npm run check:deploy");
  expect(readFileSync(new URL("../.github/workflows/tests.yml", import.meta.url), "utf8")).toContain("npm run check:deploy");
});
