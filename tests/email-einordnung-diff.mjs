/* ab Agent 1.10.0: Der Gründer hat die Korrektur der E-Mail-Einordnung ausdrücklich beauftragt (Entwicklungsauftrag 2.45 §9).
   Die bisherigen Byte-Gleichheits-Prüfungen des E-Mail-Teils bleiben streng: agent-email.mjs muss weiter byte-gleich sein;
   in connectors.mjs dürfen sich AUSSCHLIESSLICH die Zeilen der Einordnung unterscheiden (Kategorien, Technik-Erkennung,
   Wortlisten, Ausnahme für no-reply, Formular-Kennzeichen). Zugriff, Abruf, Speicherung, Adressen und Rechte bleiben gleich. */
const EINORDNUNG = [
  /^  \/\/ ab Agent 1\.10\.0/,
  /^  \/\/ vorher wurde z\. B\./,
  /^  \/\/ Zahlungsbestätigungen sind keine/,
  /^  (technik_fehler|sicherheit|technik|zahlung): \{ titel:/,
  /^\/\* ab Agent 1\.10\.0: technische Herkunft/,
  /^const TECH_(DOMAIN|BETREFF) = /,
  /^  \["(rechnung|zahlung)", /,
  /^export function einordnen\(/,
  /^  const tech = formular \? null : technikArt/,
  /^  if \(tech\) return tech;$/,
  /^  if \(\/\(no-\?reply\|do-\?not-\?reply\|mailer-daemon\|postmaster\)@\/i\.test\(h\.from \|\| ""\) && !\[/,
  /^  const k1 = einordnen\(\{ betreff, domain, eigeneDomains(, formular: true)? \}\),$/,
  /^    k2 = einordnen\(\{ betreff: str\(f\.nachricht, 2000\), domain, eigeneDomains(, formular: true)? \}\);$/,
];
function ohneEinordnung(text) {
  const out = [];
  let inTechnikArt = false;
  for (const z of text.split("\n")) {
    if (/^export function technikArt\(/.test(z)) inTechnikArt = true;
    if (inTechnikArt) {
      if (z === "}") inTechnikArt = false;
      continue;
    }
    if (EINORDNUNG.some((re) => re.test(z))) continue;
    out.push(z);
  }
  return out.join("\n");
}
export function nurEinordnungGeaendert(alt, neu) {
  const adressen = (t) => [...new Set(t.match(/https?:\/\/[^\s"'`)]+/g) || [])].sort().join(" ");
  const aufrufe = (t) => (t.match(/\bfetch\s*\(|\bscope\b|googleapis|\bmethod:\s*"[A-Z]+"/g) || []).length;
  return { rest: ohneEinordnung(neu) === ohneEinordnung(alt), adressen: adressen(neu) === adressen(alt), aufrufe: aufrufe(neu) === aufrufe(alt) };
}
