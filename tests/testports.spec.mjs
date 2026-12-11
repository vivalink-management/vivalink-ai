// Testinfrastruktur: eigene Testserver bekommen Ports, die kein paralleler Testprozess und nicht das Betriebssystem
// (zufällige Ports für ausgehende Verbindungen und Port 0) gleichzeitig vergeben kann. Hintergrund: Lauf #508
// (11.12.2026) – ein Update-Test sprach mit dem Server eines anderen Tests, weil beide denselben Port erhalten hatten.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { freePort, portBereich, PORT_BASIS, PORT_BEREICH, PORT_PROZESSE } from "./helpers.mjs";

test("Testports: je paralleler Testprozess ein eigener Bereich, unterhalb der zufälligen Ports des Betriebssystems", async ({}, info) => {
  // Bereiche verschiedener Prozesse überschneiden sich nie
  const bereiche = Array.from({ length: PORT_PROZESSE }, (_, i) => portBereich(i));
  for (let i = 1; i < bereiche.length; i++) expect(bereiche[i][0]).toBeGreaterThan(bereiche[i - 1][1]);
  const ende = bereiche.at(-1)[1];
  let zufallAb = 32768;
  try {
    zufallAb = Number(readFileSync("/proc/sys/net/ipv4/ip_local_port_range", "utf8").trim().split(/\s+/)[0]) || zufallAb;
  } catch {}
  expect(ende).toBeLessThan(zufallAb);
  expect(PORT_BASIS).toBeGreaterThan(25400 + 99); // über den festen Ports der Tests (4173–4500, 8787, 9231, PostgreSQL 25400+)
  // Dieser Prozess vergibt nur aus seinem Bereich, fortlaufend, ohne Wiederholung
  const [von, bis] = portBereich(info.parallelIndex);
  const ports = [];
  for (let i = 0; i < 5; i++) ports.push(await freePort());
  expect(new Set(ports).size).toBe(5);
  for (const p of ports) expect(p >= von && p <= bis).toBe(true);
  // belegter Port wird übersprungen
  const naechster = von + ((ports.at(-1) - von + 1) % PORT_BEREICH);
  const s = createServer();
  const belegt = await new Promise((ok) => (s.once("error", () => ok(false)), s.listen(naechster, "127.0.0.1", () => ok(true))));
  try {
    const p = await freePort();
    if (belegt) expect(p).not.toBe(naechster);
    expect(p >= von && p <= bis).toBe(true);
  } finally {
    await new Promise((r) => s.close(() => r()));
  }
});
