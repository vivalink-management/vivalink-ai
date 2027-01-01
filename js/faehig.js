/* ab 2.39.0: Zentraler Fähigkeitenkatalog der Management AI
   Warum: Im Praxistest (10.12.2026) kannte die KI ihre eigenen Fähigkeiten nicht. Sie nannte Arbeiten „vollständig
   selbstständig“, die deine Bestätigung brauchen, ließ den Hintergrund-Agenten weg und verwechselte fehlende Technik mit
   bewusst gesetzten Sicherheitsgrenzen. Jetzt gibt es EINE maschinenlesbare Grundlage für
   - die Berechtigungsprüfung (Stufe kommt aus der Richtlinie POLICY in js/actions.js – der Katalog kann sie nur strenger,
     nie großzügiger machen),
   - die Antworten im KI-Chat (Fähigkeiten-Fragen werden aus diesem Katalog beantwortet, nicht vom Sprachmodell erfunden),
   - den Kontext für das Sprachmodell (kurze Fassung),
   - den Management-Lauf (js/lauf.js) und die Oberfläche (Mehr › Autonomie).
   Sechs Kategorien (Auftrag 2.39, Abschnitt 3):
     selbst       vollständig selbstständig (automatisch, ohne Rückfrage)
     rueckgaengig automatisch mit Rückgängig-Punkt
     freigabe     vollständig vorbereitet – braucht deine Freigabe (ein Tipp)
     info         wartet auf Informationen von dir (ergibt sich aus der aktuellen Lage)
     technisch    technisch noch nicht möglich
     verboten     bewusst ausgeschlossen (Sicherheitsrichtlinie oder nicht erteilte Berechtigung)
   Zusätzlich je Fähigkeit: wo sie läuft (App, Hintergrund-Agent, geplante Claude-Aufgabe, nur manuell), ob sie bei
   ausgeschalteten Geräten läuft, ob sie Internet braucht, ob Daten lokal bleiben, ob der Chat sie auslösen kann. */

const FAEHIG_KAT = {
  selbst: { n: "Vollständig selbstständig", k: "erledige ich ohne Rückfrage" },
  rueckgaengig: { n: "Selbstständig mit Rückgängig-Punkt", k: "erledige ich selbst; du kannst es mit einem Tipp rückgängig machen" },
  freigabe: { n: "Vorbereitet – braucht deine Freigabe", k: "bereite ich vollständig vor; erst dein Tipp führt es aus" },
  info: { n: "Wartet auf Informationen von dir", k: "geht erst weiter, wenn du eine Angabe ergänzt" },
  technisch: { n: "Technisch noch nicht möglich", k: "dafür fehlt mir eine technische Fähigkeit" },
  verboten: { n: "Bewusst ausgeschlossen", k: "untersagt durch deine Sicherheitsrichtlinie oder nicht erteilte Berechtigung" },
};
const FAEHIG_RANG = { selbst: 0, rueckgaengig: 1, freigabe: 2, verboten: 3 };
const FAEHIG_WO = { app: "App (bei geöffneter App auf iPhone/iPad)", agent: "Hintergrund-Agent (Server, auch bei ausgeschalteten Geräten)", claude: "Geplante Claude-Aufgabe (auch bei ausgeschalteten Geräten)", manuell: "Nur manuell durch dich", keine: "–" };
let FAEHIG_CLAUDE = null; // Aufgaben-Postfach eingerichtet? (wird beim Management-Lauf ermittelt)
const POL_KAT = (lvl, never) => (never || lvl >= 3 ? "verboten" : lvl === 2 ? "freigabe" : lvl === 1 ? "rueckgaengig" : "selbst");

/* Katalog. kat = erklärte Kategorie; bei Einträgen mit policy gilt die strengere aus Katalog und Richtlinie.
   aus = läuft bei ausgeschalteten Geräten · netz = braucht Internet · lokal = Daten bleiben auf dem Gerät ·
   chat = der KI-Chat kann es auslösen · auftrag = nur auf deinen ausdrücklichen Auftrag (z. B. im Chat) */
const FAEHIG = [
  // App: läuft beim Öffnen und auf Auftrag im Chat – Daten bleiben verschlüsselt auf deinen Geräten
  { id: "lauf", policy: "lauf.run", wo: "app", aus: false, netz: false, lokal: true, chat: true, n: "Management-Lauf: Lage erfassen, Probleme erkennen, erlaubte Arbeiten erledigen, Rest vorbereiten, Ergebnis prüfen" },
  { id: "analyse", policy: "lauf.run", wo: "app", aus: false, netz: false, lokal: true, chat: true, n: "Bereichsübergreifende Analyse (Aufgaben, Ziele, Kennzahlen, Finanzen, Instagram, Gedächtnis, Agent-Eingang)" },
  { id: "sicherung", policy: "snapshot.auto", wo: "app", aus: false, netz: false, lokal: true, n: "Automatische Sicherungspunkte" },
  { id: "rep-technik", policy: "repair.technik", wo: "app", aus: false, netz: false, lokal: true, chat: true, n: "Technische Selbstreparatur ohne Datenänderung (hängende Synchronisierung, veraltete Offline-Speicher)" },
  { id: "rep-daten", policy: "repair.auto", wo: "app", aus: false, netz: false, lokal: true, chat: true, n: "Eindeutige Datenfehler reparieren (verwaiste Verweise, ungültige Fristen, exakte Doppel-Einträge)" },
  { id: "ig-auto", policy: "studio.autoDraft", wo: "app", aus: false, netz: false, lokal: true, chat: true, n: "Instagram-Entwürfe aus bestätigten Fakten (z. B. Meetup-Ankündigung) – nur Entwürfe" },
  { id: "ig-pruefen", policy: "studio.check", wo: "app", aus: false, netz: false, lokal: true, chat: true, n: "Unbelegte oder veraltete Instagram-Entwürfe zur Prüfung markieren (nichts wird gelöscht)" },
  { id: "verknuepfen", policy: "plan.link", wo: "app", aus: false, netz: false, lokal: true, chat: true, n: "Hinweise mit passenden vorhandenen Aufgaben verknüpfen (statt doppelte Aufgaben)" },
  { id: "kpi", policy: "kpi.fetch", wo: "app", aus: false, netz: true, lokal: false, n: "Kennzahlen aus der Verwaltung abrufen (nur lesend, wenn gekoppelt)" },
  { id: "belege", policy: "fin.entwurf", wo: "app", aus: false, netz: true, lokal: true, n: "Finanz-Entwürfe aus E-Mail-Kopfzeilen anlegen und Zusammenhänge markieren (Betrag/Frist bleiben unbekannt)" },
  { id: "chat-aufgabe", policy: "chat.task.add", wo: "app", aus: false, netz: false, lokal: true, chat: true, auftrag: true, n: "Aufgaben anlegen oder abhaken" },
  { id: "chat-entwuerfe", policy: "chat.drafts", wo: "app", aus: false, netz: false, lokal: true, chat: true, auftrag: true, n: "Instagram-Entwürfe für freie Termine vorbereiten" },
  { id: "chat-massnahme", policy: "chat.measure", wo: "app", aus: false, netz: false, lokal: true, chat: true, auftrag: true, n: "Empfehlung als Maßnahme mit Erfolgskontrolle anlegen" },
  { id: "claude-paket", policy: "task.publish", wo: "app", aus: false, netz: true, lokal: false, chat: true, n: "Auftrag mit öffentlichen Fakten für die geplante Claude-Aufgabe bereitstellen" },
  { id: "loesung", policy: "plan.apply", wo: "app", aus: false, netz: false, lokal: true, chat: true, n: "Vorbereitete Lösungen übernehmen (neue Fristen, Prioritäten, Ergänzungen aus bestätigtem Wissen, Zielvorschlag)" },
  // ab 2.44: Kategorie-Freigaben – Stufe 2; selbst nur, solange du die jeweilige Kategorie eingeschaltet hast (Mehr › Autonomie)
  { id: "kat-fristen", policy: "kat.fristen", wo: "app", aus: false, netz: false, lokal: true, n: "Kategorie-Freigabe: Fristen und Prioritäten selbst ordnen" },
  { id: "kat-wissen", policy: "kat.wissen", wo: "app", aus: false, netz: false, lokal: true, n: "Kategorie-Freigabe: Gedächtnis und Markenprofil aus bestätigten Einträgen ergänzen" },
  { id: "kat-widerspruch", policy: "kat.widerspruch", wo: "app", aus: false, netz: false, lokal: true, n: "Kategorie-Freigabe: veraltete Gedächtnis-Dubletten ersetzen" },
  { id: "kat-pakete", policy: "kat.pakete", wo: "app", aus: false, netz: false, lokal: true, n: "Kategorie-Freigabe: Arbeitspakete ohne Außenwirkung vollständig selbst bearbeiten (höchstens 2/Woche, 30 Tage)" },
  { id: "kat-entwuerfe", policy: "kat.entwuerfe", wo: "app", aus: false, netz: false, lokal: true, n: "Kategorie-Freigabe: unveröffentlichte Instagram-Entwürfe aufräumen" },
  { id: "gedaechtnis", policy: "chat.memory", wo: "app", aus: false, netz: false, lokal: true, chat: true, n: "Information ins Gedächtnis übernehmen" },
  { id: "massnahme-start", policy: "measure.start", wo: "app", aus: false, netz: false, lokal: true, n: "Maßnahme starten" },
  { id: "post-frei", policy: "post.approve", wo: "app", aus: false, netz: false, lokal: true, n: "Instagram-Beitrag freigeben" },
  { id: "finanz", policy: "fin.edit", wo: "app", aus: false, netz: false, lokal: true, n: "Finanzeintrag erfassen, ändern oder löschen (auch wiederkehrende Ausgaben aus Vorschlägen)" },
  { id: "entscheidung", policy: "dec.edit", wo: "app", aus: false, netz: false, lokal: true, n: "Entscheidungen festhalten" },
  { id: "agent-frei", policy: "agent.decide", wo: "app", aus: false, netz: true, lokal: false, n: "Vorgänge des Hintergrund-Agenten freigeben oder ablehnen" },
  // Hintergrund-Agent (Cloudflare Worker, Zeitplan alle 15 Minuten) – sieht nur, was ihm ausdrücklich freigegeben ist
  { id: "ag-gesund", kat: "selbst", wo: "agent", aus: true, netz: true, lokal: false, n: "Täglicher technischer Gesundheitscheck und Selbstprüfung", job: "gesundheit" },
  { id: "ag-erreich", kat: "selbst", wo: "agent", aus: true, netz: true, lokal: false, n: "Erreichbarkeit von Webseite und Kunden-App alle 3 Stunden prüfen", job: "erreichbarkeit" },
  { id: "ag-web", kat: "selbst", wo: "agent", aus: true, netz: true, lokal: false, chat: true, n: "Webseite täglich prüfen (Sicherheit, Links, Inhalt) – auf Auftrag im Chat sofort erneut", job: "webpruefung" },
  { id: "ag-mail", kat: "selbst", wo: "agent", aus: true, netz: true, lokal: false, n: "Neue E-Mails einordnen – nur Kopfzeilen (Absender, Betreff, Datum)", job: "email" },
  { id: "ag-store", kat: "selbst", wo: "agent", aus: true, netz: true, lokal: false, n: "iOS-App im App Store prüfen (öffentliche Abfrage)", job: "appstore" },
  { id: "ag-stripe", kat: "selbst", wo: "agent", aus: true, netz: true, lokal: false, n: "Stripe-Monatssummen abrufen (nur lesend)", job: "stripe" },
  { id: "ag-besucher", kat: "selbst", wo: "agent", aus: true, netz: true, lokal: false, n: "Besucherzahlen der Webseite abrufen", job: "webstatistik" },
  { id: "ag-eingang", kat: "freigabe", wo: "agent", aus: true, netz: true, lokal: false, n: "Vorgänge für deinen Eingang vorbereiten (Belege, Kundenservice, Webseiten-Hinweise mit Lösung)" },
  // Geplante Claude-Aufgaben (Claude Pro, Aufgaben-Postfach) – nur öffentliche Fakten
  { id: "cl-instagram", policy: "task.fetch", wo: "claude", aus: true, netz: true, lokal: false, n: "Instagram-Entwürfe aus öffentlichen Fakten schreiben (kommen als Entwürfe zurück)" },
  { id: "cl-analyse", policy: "task.fetch", wo: "claude", aus: true, netz: true, lokal: false, n: "Wochenanalyse aus zusammengefassten Zahlen (kommt als Einschätzung zurück; Aufgaben nur als Vorschlag)" },
  { id: "cl-stoerung", policy: "incident.report", wo: "claude", aus: true, netz: true, lokal: false, n: "Schwere technische Störung an Claude melden (nur technische Angaben); Reparatur kommt als Pull Request, den nur du freigibst" },
  // Technisch (noch) nicht möglich – mit Grund und datensparsamer Alternative
  { id: "x-privat-aus", kat: "technisch", wo: "keine", aus: false, n: "Private Unternehmensdaten (Aufgaben, Gedächtnis, Finanzen) bei ausgeschalteten Geräten auswerten", warum: "Ende-zu-Ende-Verschlüsselung: Der Server speichert nur verschlüsselte Daten und kann sie nicht lesen.", alternative: "Mit der von dir freigegebenen, datensparsamen Zusammenfassung (Phase, Schwerpunkte, Fristen, Zähler – keine Gedächtnis-Inhalte, Kundendaten, Zugangsdaten oder Beträge; widerrufbar mit sofortiger Löschung) arbeitet der Agent auch bei ausgeschalteten Geräten: Befunde erkennen, Recherchen an Claude vergeben, Ergebnisse prüfen und speichern, Entscheidungsvorlagen vorbereiten, KI-Einordnung. Änderungen an deinen verschlüsselten Einträgen selbst macht der Management-Lauf beim nächsten Öffnen." },
  { id: "x-instagram-stat", kat: "technisch", wo: "keine", n: "Instagram-Statistik (Reichweite, Follower) automatisch abrufen", warum: "Keine Verbindung zu Instagram (Meta-Schnittstelle nicht eingerichtet).", alternative: "Werte trägst du unter Kennzahlen ein; die Analyse nutzt sie sofort." },
  { id: "x-kalender", kat: "technisch", wo: "keine", n: "Termine in deinen Kalender eintragen", warum: "Keine Kalenderverbindung vorhanden." },
  { id: "x-lang", kat: "technisch", wo: "keine", n: "Sehr lange KI-Antworten in einem Stück", warum: "Das kostenlose KI-Modell gibt höchstens etwa 550 Wörter je Antwort aus.", alternative: "Die App erkennt abgeschnittene Antworten, lässt sie einmal fortsetzen oder kennzeichnet sie als unvollständig." },
  { id: "x-training", kat: "technisch", wo: "keine", n: "Das Sprachmodell selbst trainieren", warum: "Das kostenlose Modell (Workers AI) ist fest; gelernt wird über gespeicherte Rückmeldungen, Regeln und Rangfolgen – nicht durch Training." },
  // Bewusst ausgeschlossen
  { id: "v-post", policy: "post.publish", wo: "manuell", n: "Instagram-Beiträge, Reels oder Stories veröffentlichen" },
  { id: "v-mail", policy: "email.send", wo: "manuell", n: "E-Mails versenden" },
  { id: "v-dm", policy: "social.reply", wo: "manuell", n: "Kommentare oder Direktnachrichten beantworten" },
  { id: "v-zahlung", policy: "payment.trigger", wo: "manuell", n: "Zahlungen oder Erstattungen auslösen" },
  { id: "v-bank", policy: "bank.connect", wo: "manuell", n: "Bankverbindung einrichten" },
  { id: "v-vertrag", policy: "contract.sign", wo: "manuell", n: "Verträge abschließen" },
  { id: "v-preis", policy: "price.change", wo: "manuell", n: "Preise festlegen" },
  { id: "v-werbung", policy: "ads.paid", wo: "manuell", n: "Bezahlte Werbung starten" },
  { id: "v-dienst", policy: "service.paid", wo: "manuell", n: "Kostenpflichtige Dienste aktivieren" },
  { id: "v-prod", policy: "prod.write", wo: "manuell", n: "Kunden-App, Rork oder die Kundendatenbank ändern" },
  { id: "v-konto", policy: "account.change", wo: "manuell", n: "Webseite, Domain, DNS oder externe Konten ändern" },
  { id: "v-mailinhalt", kat: "verboten", wo: "keine", erweiterbar: true, n: "E-Mail-Inhalte und Anhänge lesen", warum: "Berechtigung bewusst nur für Kopfzeilen erteilt (gmail.metadata). Erweiterung nur mit deiner ausdrücklichen Zustimmung." },
  { id: "v-strategie", kat: "verboten", wo: "manuell", n: "Strategische Entscheidungen als beschlossen speichern", warum: "Geschäftsentscheidungen triffst nur du; ich bereite Vorschläge vor." },
];

/* Wirksame Kategorie: die strengere aus Katalog und Richtlinie (nie großzügiger als POLICY) */
function faehigKat(e) {
  const P = typeof POLICY !== "undefined" && e.policy ? POLICY[e.policy] : null;
  if (e.policy && !P) return "verboten"; // unbekannte Handlung → aus Sicherheitsgründen ausgeschlossen
  const pk = P ? POL_KAT(P.lvl, P.never) : null;
  if (!e.kat) return pk;
  if (!pk || !(e.kat in FAEHIG_RANG)) return e.kat;
  return FAEHIG_RANG[pk] > FAEHIG_RANG[e.kat] ? pk : e.kat;
}
/* Ist die Fähigkeit derzeit eingerichtet? true / false / null (unbekannt) */
function faehigAktiv(e) {
  if (e.wo === "agent") {
    const st = typeof AGENT !== "undefined" && AGENT ? AGENT.status : null;
    if (typeof agentUrl === "function" && !agentUrl()) return false;
    if (!st) return null;
    if (st.einstellungen && st.einstellungen.notaus) return false;
    if (e.job === "email") return !!(st.email && st.email.verbunden);
    if (e.job === "webpruefung") return !!(st.webseite && st.webseite.url);
    if (e.job === "appstore") return st.appstore != null;
    if (e.job === "erreichbarkeit") return !!st.ueberwachung;
    if (e.job && st.aufgaben && st.aufgaben[e.job]) return !st.aufgaben[e.job].gesperrt && !st.aufgaben[e.job].pausiert;
    return true;
  }
  if (e.wo === "claude") return typeof FAEHIG_CLAUDE !== "undefined" ? FAEHIG_CLAUDE : null;
  if (e.id === "kpi") return typeof KPI_ON === "function" ? !!KPI_ON() : null;
  return true;
}
function faehigListe() {
  return FAEHIG.map((e) => ({ ...e, k: faehigKat(e), aktiv: faehigAktiv(e) }));
}
/* Fehlende Informationen: ergibt sich aus der aktuellen Lage (Maßnahmen und vorbereitete Lösungen mit „es fehlt“) */
function faehigInfoFehlt(T = S) {
  const L = [];
  if (typeof kxMassnahmen === "function") for (const m of kxMassnahmen(T, 10)) if (m.wer === "fehlt") L.push({ n: m.titel, warum: m.ki });
  return L.slice(0, 6);
}

/* Antwort auf Fähigkeiten-Fragen – deterministisch aus dem Katalog (kein Sprachmodell, nichts erfunden) */
const FAEHIG_FRAGE_RE = /((welche|was (für)?)\b[^?]{0,60}\b(kannst|könntest|darfst|wirst) du\b[^?]{0,80}\b(selbst|selbstständig|selbständig|eigenständig|allein|alleine|ohne (mich|meine|dass)|automatisch|erledigen|übernehmen|vorbereiten|ausführen)|(ausgeschaltet|ausgeschalten|abgeschaltet|offline|nicht (an|eingeschaltet|online)|wenn (ich|mein (iphone|ipad|handy|gerät)) (schlafe|aus|nicht))|\b(deine|eigene[n]?) (fähigkeiten|möglichkeiten|grenzen|berechtigungen|rechte)\b|\bwas (fehlt dir|kannst du (noch )?nicht|darfst du nicht)\b|\bwelche (technischen )?fähigkeiten\b|\bwas (kannst|darfst) du (alles|eigentlich|überhaupt)\b)/i;
function faehigFrage(text) {
  const t = String(text || "");
  return FAEHIG_FRAGE_RE.test(t) && !(typeof KX_FRAGE_RE !== "undefined" && /(wichtigst|größt|dringendst|top)\w*\s+(\d+\s+|zwei |drei |vier |fünf |sechs |sieben |acht |zehn )?(maßnahm|massnahm|hebel|prioritä|baustell)/i.test(t));
}
function faehigBloecke(text = "", T = S) {
  const L = faehigListe();
  const B = [];
  const nm = (e) => e.n + (e.auftrag ? " (auf deinen Auftrag)" : "") + (e.aktiv === false ? " – derzeit nicht eingerichtet/aktiv" : "");
  const off = /(ausgeschalt|abgeschalt|offline|nicht (an|eingeschaltet|online)|schlafe|gerät|iphone|ipad)/i.test(text);
  B.push({ k: "hinweis", t: "Diese Übersicht stammt aus dem Fähigkeitenkatalog der App (gleiche Grundlage wie die Berechtigungsprüfung) – nicht vom Sprachmodell formuliert." });
  const agent = L.filter((e) => e.aus && (e.wo === "agent" || e.wo === "claude"));
  const offBlock = () => {
    B.push({ k: "h", t: "Bei ausgeschaltetem iPhone und iPad" });
    const sel = agent.filter((e) => e.k === "selbst" || e.k === "rueckgaengig");
    B.push({ k: "fakt", t: "Selbstständig (Hintergrund-Agent bzw. geplante Claude-Aufgabe): " + sel.map(nm).join("; ") + "." });
    const vb = agent.filter((e) => e.k === "freigabe");
    if (vb.length) B.push({ k: "fakt", t: "Bereitet vor, du entscheidest später: " + vb.map(nm).join("; ") + "." });
    const x = L.find((e) => e.id === "x-privat-aus");
    B.push({ k: "fakt", t: "Nicht möglich: " + x.n + ". Grund: " + x.warum + " " + x.alternative });
  };
  if (off) offBlock();
  const app = L.filter((e) => e.wo === "app");
  B.push({ k: "h", t: FAEHIG_KAT.selbst.n + " (bei geöffneter App)" });
  B.push({ k: "fakt", t: app.filter((e) => e.k === "selbst").map(nm).join("; ") + "." });
  B.push({ k: "h", t: FAEHIG_KAT.rueckgaengig.n });
  B.push({ k: "fakt", t: app.filter((e) => e.k === "rueckgaengig").map(nm).join("; ") + "." });
  B.push({ k: "h", t: FAEHIG_KAT.freigabe.n });
  B.push({ k: "fakt", t: L.filter((e) => e.k === "freigabe").map(nm).join("; ") + ". Das ist NICHT selbstständig – ohne deinen Tipp passiert nichts." });
  const info = faehigInfoFehlt(T);
  B.push({ k: "h", t: FAEHIG_KAT.info.n });
  B.push({ k: info.length ? "fakt" : "hinweis", t: info.length ? info.map((x) => x.n).join("; ") + "." : "Derzeit wartet nichts auf eine Angabe von dir." });
  if (!off) offBlock();
  B.push({ k: "h", t: FAEHIG_KAT.technisch.n });
  for (const e of L.filter((e) => e.k === "technisch")) B.push({ k: "fakt", t: e.n + " – " + e.warum + (e.alternative ? " " + e.alternative : "") });
  B.push({ k: "h", t: FAEHIG_KAT.verboten.n + " (keine fehlende Technik, sondern deine Grenzen)" });
  B.push({ k: "fakt", t: L.filter((e) => e.k === "verboten").map((e) => e.n + (e.erweiterbar ? " (erweiterbar nur mit deiner Zustimmung)" : "")).join("; ") + "." });
  B.push({ k: "h", t: "Was du im Chat direkt auslösen kannst" });
  B.push({ k: "fakt", t: "„Erledige alles, was du selbst kannst“ startet einen Management-Lauf: Ich erledige die erlaubten Arbeiten, prüfe das Ergebnis, bereite den Rest zur Freigabe vor und berichte getrennt nach erledigt / vorbereitet / wartet / nicht möglich / nicht erlaubt / nicht nötig. Außerdem: Aufgaben anlegen oder abhaken, Instagram-Entwürfe, Maßnahmen, Webseite durch den Agenten erneut prüfen lassen." });
  return B;
}
/* Kurzfassung für das Sprachmodell (damit es seine Fähigkeiten nicht erfindet) */
function faehigText() {
  const L = faehigListe();
  const g = (k, f = () => true) =>
    L.filter((e) => e.k === k && f(e))
      .map((e) => e.n.replace(/ \(.*?\)/g, ""))
      .slice(0, 8)
      .join("; ");
  return [
    "EIGENE FÄHIGKEITEN (Fähigkeitenkatalog der App – verbindlich; erfinde keine weiteren; was Freigabe braucht, ist NIE „selbstständig“):",
    "- Selbstständig (App): " + g("selbst", (e) => e.wo === "app"),
    "- Selbstständig mit Rückgängig (App): " + g("rueckgaengig", (e) => e.wo === "app"),
    "- Bei ausgeschalteten Geräten (Hintergrund-Agent/Claude-Aufgabe): " + g("selbst", (e) => e.aus),
    "- Nur nach Freigabe durch den Gründer: " + g("freigabe"),
    "- Technisch nicht möglich: " + g("technisch"),
    "- Bewusst ausgeschlossen: " + g("verboten"),
  ].join("\n");
}
/* Übersicht in „Mehr › Autonomie“ */
function faehigHtml() {
  const L = faehigListe();
  const row = (e) => `<li>${esc(e.n)}${e.auftrag ? ' <span class="mut">(auf Auftrag)</span>' : ""}<div class="mut">${esc(FAEHIG_WO[e.wo] || "")}${e.aus ? " · auch bei ausgeschalteten Geräten" : ""}${e.netz ? " · braucht Internet" : e.lokal ? " · lokal auf dem Gerät" : ""}${e.aktiv === false ? " · derzeit nicht aktiv" : ""}${e.warum ? " · " + esc(e.warum) : ""}</div></li>`;
  return `<div class="card" id="faehig"><b>Fähigkeiten der Management AI</b><div class="mut">Eine gemeinsame Grundlage für Berechtigungsprüfung, KI-Chat und Ausführung. Stufen kommen aus deiner Richtlinie – der Katalog kann sie nur strenger machen.</div>${["selbst", "rueckgaengig", "freigabe", "technisch", "verboten"]
    .map((k) => {
      const E = L.filter((e) => e.k === k);
      return E.length ? `<details class="austufe"><summary>${esc(FAEHIG_KAT[k].n)} (${E.length})</summary><ul class="austl">${E.map(row).join("")}</ul></details>` : "";
    })
    .join("")}${unabhaengigkeitHtml()}</div>`;
}
/* ab 2.55: Unabhängigkeit von Claude je Arbeitsbereich – Einstufung nach dem Stand der Technik (21.12.2026), Beleg nur aus
   echten Daten (Aktionsprotokoll, 7-Tage-Messung des Agenten, gemeinsames Wissen). Ohne Daten steht „unbelegt“ – die
   Einstufung ist dann eine Aussage über die Technik, nicht über den Betrieb. */
const UNABH_KLASSE = {
  ohne: "vollständig ohne Claude",
  rueckfall: "Claude nur als Rückfall",
  zwingend: "Claude zwingend",
  vorbereitet: "vorbereitet, nicht aktiviert",
  nicht: "derzeit nicht lösbar",
};
const UNABH_BEREICHE = [
  ["unternehmen", "Unternehmensarbeit", "rueckfall", "Arbeitspakete, fertige Entwürfe, Fristen und Gedächtnis in der App ohne Claude; Instagram-Entwürfe und Wochenanalyse zusätzlich über die geplante Claude-Aufgabe"],
  ["recherche", "Recherche", "rueckfall", "eigene Recherche des Agenten (öffentliche Quellen, KI-Worker); Claude nur, wenn die eigene Recherche nicht reicht"],
  ["analyse", "Analyse", "rueckfall", "KI-Worker (kostenloses Kontingent) und regelbasierte Ursachenanalyse; Claude-Analyse als Rückfall"],
  ["fehler", "Fehlerbehebung", "rueckfall", "bekannte Ursachen repariert der Agent selbst; Codekorrekturen unbekannter Fehler durch die eigene KI bisher nur in Übungen nachgewiesen"],
  ["weiter", "Weiterentwicklung", "zwingend", "neue Funktionen entwickelt Claude; die App bereitet Entwicklungsaufträge vor, startet sie aber nicht (KI_KORREKTUR_AUTO aus)"],
  ["tests", "Tests", "ohne", "automatische Prüfungen in GitHub Actions bei jeder Änderung"],
  ["qs", "Qualitätssicherung", "rueckfall", "automatische Prüfung KI-erzeugter Tests und Abnahmetests; Release-Prüfung bisher durch Claude"],
  ["pr", "Pull Requests", "ohne", "Entwurfs-PRs der eigenen KI (bisher nur Übungen); Zusammenführen nur durch dich"],
  ["release", "Veröffentlichungen", "zwingend", "Merge nach deiner Freigabe führt bisher Claude aus (main-Schutz bleibt)"],
  ["agent", "Agent-Bereitstellung", "vorbereitet", "Ablauf ohne Claude vorhanden; braucht Umgebung und Token, die nur du anlegst"],
  ["kiworker", "KI-Worker-Bereitstellung", "zwingend", "Bereitstellung bisher nur über Claude"],
  ["vltest", "VL Test", "vorbereitet", "Ablauf im Testrepository eingerichtet; Umstellung der Pages-Quelle durch dich offen"],
];
function unabhaengigkeit(ctx = {}) {
  const now = ctx.now || Date.now();
  const m = ctx.messung && ctx.messung.laeuft ? ctx.messung.echt || {} : null;
  const A = (ctx.actions || []).filter((a) => a && a.at >= now - 30 * 864e5);
  const W = ctx.wissen || [];
  const autoOk = A.filter((a) => a.by === "auto" && a.ok && !(typeof VP_ROUTINE !== "undefined" && VP_ROUTINE.test(a.name || ""))).length; // Routine zählt nicht
  const claude = m ? m.claudeRueckgriffe || 0 : null;
  const gr = m ? m.claudeGruende || {} : {};
  const grText = (re) => Object.entries(gr).filter(([k]) => re.test(k)).reduce((x, [, v]) => x + v, 0);
  const B = {
    unternehmen: autoOk ? autoOk + " selbstständige Handlungen der App ohne Routine in 30 Tagen (Aktionsprotokoll)" : null,
    recherche: W.length ? W.filter((w) => w.quelle === "recherche").length + " eigene Recherche(n), " + W.filter((w) => w.quelle !== "recherche").length + " über Claude (gemeinsames Wissen)" : null,
    analyse: m && (m.kiAnalysenOk || m.kiAnalysenFehl) ? m.kiAnalysenOk + " KI-Analysen erfolgreich, " + (m.kiAnalysenFehl || 0) + " fehlgeschlagen (Messung)" : null,
    fehler: m && (m.serverReparaturen || m.korrekturenVorbereitet || m.korrekturenFehlgeschlagen) ? (m.serverReparaturen || 0) + " Serverreparaturen (" + (m.stoerungenSelbstBehoben || 0) + " wirksam), " + (m.korrekturenVorbereitet || 0) + " Codekorrekturen vorbereitet (Messung)" : null,
    tests: m && m.actionsMinuten ? m.actionsMinuten + " Minuten GitHub Actions (Messung)" : null,
  };
  return UNABH_BEREICHE.map(([k, n, kl, t]) => {
    const r = grText(new RegExp(k === "recherche" ? "recherche" : k === "analyse" ? "analyse" : k === "fehler" ? "korrektur|fehler|stoerung" : "^$"));
    return { k, n, klasse: kl, text: t, beleg: B[k] || null, claude: claude === null ? null : r || 0 };
  });
}
function unabhaengigkeitHtml() {
  const U = unabhaengigkeit({ messung: typeof AUF !== "undefined" && AUF && AUF.daten ? AUF.daten.messung : null, actions: typeof ACTIONS !== "undefined" ? ACTIONS : [], wissen: typeof AUF_WISSEN !== "undefined" && AUF_WISSEN ? AUF_WISSEN.liste || [] : [] });
  return `<details class="austufe" id="unabh"><summary>Unabhängigkeit von Claude (${U.filter((u) => u.klasse === "ohne").length} von ${U.length} Bereichen ohne Claude)</summary><ul class="austl">${U.map((u) => `<li data-bereich="${u.k}" data-klasse="${u.klasse}"><b>${esc(u.n)}</b> – ${esc(UNABH_KLASSE[u.klasse])}<div class="mut">${esc(u.text)}</div><div class="mut" data-beleg="${u.beleg ? "ja" : "nein"}">Beleg: ${u.beleg ? esc(u.beleg) : "unbelegt (keine Betriebsdaten auf diesem Gerät)"}${u.claude ? " · Rückgriffe auf Claude: " + esc(String(u.claude)) : ""}</div></li>`).join("")}</ul><div class="mut">Einstufung = Stand der Technik (21.12.2026); „Beleg“ nur aus echten Daten. Ohne Beleg ist nichts im Betrieb nachgewiesen.</div></details>`;
}
/* Prüft eine Behauptung „das erledige ich selbstständig“ gegen den Katalog (für KI-Antworten) */
const FAEHIG_SELBST_RE = /(vollständig |komplett |ganz )?(selbstständig|selbständig|eigenständig|ohne (deine|dich|dein) (bestätigung|freigabe|zutun|zustimmung)|automatisch)/i;
const FAEHIG_FREIGABE_WORT = /(freigeb|veröffentlich|poste|e-?mail(s)? (senden|versenden|schicken)|zahl(ung|en)|überweis|vertrag|preis|ins gedächtnis|gedächtnis übernehm|lösung(en)? übernehm|maßnahme starten|entscheid|buch(en|ung)|webseite änder|dns|squarespace)/i;
function faehigUebertreibung(t) {
  const S_ = String(t || "").split(/(?<=[.!?])\s+/);
  return S_.filter((s) => FAEHIG_SELBST_RE.test(s) && FAEHIG_FREIGABE_WORT.test(s) && !/(nicht|nie|kein|keine|nur (nach|mit)|braucht|brauche|erst nach|mit deiner)/i.test(s));
}
