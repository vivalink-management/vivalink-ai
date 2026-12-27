/* Schritt 2: Regelmotor (feste Regeln, keine KI). kind=fakt: direkt aus deinen Daten. kind=annahme: Richtwert. */
let showAll = false;
/* Verwaltung angebunden und Zugang gültig? (Kennzahlen kommen dann automatisch) */
const KPI_ON = () => typeof KPI_STATE !== "undefined" && !!KPI_STATE && !KPI_STATE.revoked;
/* Strategische Empfehlungen aus Verhältnissen echter Kennzahlen (nur wenn beide Werte aktuell sind, ≤ 10 Tage).
   Schwellen sind Annahmen und als solche gekennzeichnet; Geschäftsentscheidungen bleiben beim Gründer. */
function ratioFindings(add) {
  const val = (k) => {
    const m = S.metrics.find((x) => x.key === k),
      c = m && cur(m);
    return c && ago(c.date) <= 10 ? c : null;
  };
  const q = (a, b) => (a && b && b.value > 0 ? a.value / b.value : null);
  const pct = (x) => Math.round(x * 100) + " %";
  const ns = q(val("noshow"), val("signups"));
  if (ns != null && ns >= 0.25)
    add("q-noshow", "metric", 2, "annahme", `Hohe Absagequote: ${pct(ns)} der Anmeldungen`, "Bestätigung 48 Stunden vorher und eine Erinnerung am Vortag einplanen; Absagegründe beim nächsten Meetup erfragen.", [`Absagen ${num(val("noshow").value)}, Anmeldungen ${num(val("signups").value)}.`, "Richtwert (Annahme): unter 25 %.", "Das Muster ist belegt, der Grund ist unbekannt."], "ai");
  const rf = q(val("refunds"), val("payments"));
  if (rf != null && rf >= 0.15)
    add("q-refund", "metric", 2, "annahme", `Erstattungen bei ${pct(rf)} der Zahlungen (30 Tage)`, "Gründe der Erstattungen prüfen. Eine Änderung der Storno- oder Preisregeln ist deine Entscheidung.", [`Erstattungen ${num(val("refunds").value)} €, Zahlungen ${num(val("payments").value)} €.`, "Richtwert (Annahme): unter 15 %."], "ai");
  const ac = q(val("active_users"), val("reg_total"));
  if (ac != null && ac < 0.3 && val("reg_total").value >= 30)
    add("q-active", "metric", 1, "annahme", `Nur ${pct(ac)} der Registrierten in den letzten 30 Tagen aktiv`, "Reaktivierung planen: Instagram-Beitrag zum nächsten Meetup und eine Einladungsrunde an länger inaktive Mitglieder.", [`Aktiv ${num(val("active_users").value)} von ${num(val("reg_total").value)}.`, "Richtwert (Annahme): mindestens 30 %."], "studio");
  // ab 2.43: eine Quote ohne Datenbasis ist unbekannt, nicht schlecht – 0 % bei 0 verschickten Einladungen ist kein Befund
  const ir = val("invite_rate");
  const irB = ir ? quoteHatBasis("invite_rate") : null;
  // ein Wert über 0 % belegt verschickte Einladungen; 0 % zählt nur mit nachweislich verschickten Einladungen
  if (ir && ir.value < 20 && irB !== false && (ir.value > 0 || irB === true))
    add("q-invite", "metric", 1, "annahme", `Annahmequote der Einladungen niedrig (${num(ir.value)} %)`, "Einladungstext, Zeitpunkt und Zielgruppe prüfen; eine Variante testen und in zwei Wochen vergleichen.", ["Richtwert (Annahme): mindestens 20 %."], "ai");
}
/* ab 2.43: Hat eine Quote eine Datenbasis? null = unbekannt (keine Grundgröße erfasst), false = Grundgröße 0, true = vorhanden.
   Gilt für alle Anzeigen und Empfehlungen: unbekannt ≠ 0, und 0 % ohne Grundgesamtheit ist keine schlechte Quote. */
const QUOTE_BASIS = Object.freeze({ invite_rate: ["einladungen_verschickt_30_tage", "invites"] });
function quoteHatBasis(k, T = S) {
  const B = QUOTE_BASIS[k];
  if (!B) return true;
  const v2 = typeof KPI_STATE !== "undefined" && KPI_STATE && KPI_STATE.v2 && KPI_STATE.v2.current;
  if (v2 && v2[B[0]] && v2[B[0]].value != null) return v2[B[0]].value > 0;
  const m = (T.metrics || []).find((x) => x.key === B[1]),
    c = m && typeof cur === "function" ? cur(m) : null;
  if (!c || ago(c.date) > 30) return null;
  return c.value > 0;
}
/* ab 2.36.1: Ergebnis nur während EINER Darstellung wiederverwenden (die Startseite fragt mehrfach). render() setzt
   FIND_MEMO auf {} und danach wieder auf null – außerhalb davon wird immer neu ausgewertet. */
let FIND_MEMO = null;
function findings() {
  if (!FIND_MEMO) return findingsCalc();
  if (!FIND_MEMO.F) FIND_MEMO.F = findingsCalc();
  return FIND_MEMO.F.slice();
}
/* Fehler der letzten 7 Tage nach Ursache (Katalog js/ursachen.js) gebündelt; vorbei = seit 24 Std. nicht mehr aufgetreten */
function fehlerBuendel(now = Date.now()) {
  const G = new Map();
  for (const e of LOG) {
    if (e.level !== "error" || now - e.at >= 7 * 864e5) continue;
    const u = typeof ursacheFuer === "function" ? ursacheFuer("err:" + e.code) : { id: e.code, titel: e.code };
    const k = u.id === "unbekannt" ? "?" + e.code : u.id;
    const g = G.get(k) || G.set(k, { key: k, titel: u.id === "unbekannt" ? "Fehler " + e.code : u.titel, n: 0, last: 0, codes: [] }).get(k);
    g.n += e.n || 1; // ab 2.38: zusammengefasste Wiederholungen zählen mit (vorher je Eintrag nur 1)
    g.last = Math.max(g.last, e.at);
    if (!g.codes.includes(e.code)) g.codes.push(e.code);
  }
  return [...G.values()].map((g) => ({ ...g, ...fehlerZustand(g, now) })).sort((a, b) => b.last - a.last);
}
/* ab 2.38: Ein Fehler gilt nie allein durch Zeitablauf als behoben. Zustände:
   aktiv (letzte 24 Std.) · nicht erneut beobachtet (kein Beleg für Behebung) · wahrscheinlich behoben (derselbe Vorgang
   ist danach nachweislich gelungen) · Reparatur ausgeführt · Reparatur erfolgreich überprüft (Reparatur + Prüfung ohne Befund) */
const FEHLER_ZUSTAND = { aktiv: "aktiv", beobachtet: "nicht erneut beobachtet", wahrscheinlich: "wahrscheinlich behoben", repariert: "Reparatur ausgeführt", geprueft: "Reparatur erfolgreich überprüft" };
function fehlerZustand(g, now = Date.now()) {
  if (now - g.last <= 864e5) return { zustand: "aktiv", vorbei: false };
  const nach = (ts) => ts && ts > g.last;
  const bereich = g.codes.join(" ");
  let beleg = null;
  if (/(^|\s)sync/.test(bereich) && typeof SYNC_STATE !== "undefined" && SYNC_STATE && nach(SYNC_STATE.last)) beleg = "Synchronisierung danach erfolgreich";
  else if (/kpi/.test(bereich) && typeof KPI_STATE !== "undefined" && KPI_STATE && nach(KPI_STATE.last)) beleg = "Kennzahlen danach erfolgreich abgerufen";
  else if (/snapshot|storage/.test(bereich) && typeof LASTSNAP !== "undefined" && LASTSNAP && nach(Date.parse(LASTSNAP + "T23:59"))) beleg = "Sicherungspunkt danach erfolgreich erstellt";
  const rep = (typeof ACTIONS !== "undefined" ? ACTIONS : []).filter((a) => /^repair\./.test(a.name) && a.ok && a.at > g.last).pop();
  if (rep) {
    const offen = typeof findRepairs === "function" ? findRepairs(S).length : 0;
    const wann = "Reparatur am " + new Date(rep.at).toLocaleDateString("de-DE");
    return now - rep.at > 864e5 && !offen ? { zustand: "geprueft", vorbei: true, beleg: wann + ", seitdem kein Fehler und keine offene Reparatur" } : { zustand: "repariert", vorbei: true, beleg: wann + " – Überprüfung läuft" };
  }
  if (beleg) return { zustand: "wahrscheinlich", vorbei: true, beleg };
  return { zustand: "beobachtet", vorbei: true };
}
const fehlerZustandZeilen = (L) => L.slice(0, 4).map((b) => b.titel + ": " + FEHLER_ZUSTAND[b.zustand] + (b.beleg ? " (" + b.beleg + ")" : " seit " + new Date(b.last).toLocaleDateString("de-DE")) + " – " + b.n + "× in 7 Tagen");
function findingsCalc() {
  const F = [],
    t = today(),
    now = Date.now(),
    open = S.tasks.filter((x) => !x.done),
    act = S.memory.filter((m) => m.active);
  const add = (id, g, sev, kind, title, action, why, tab) =>
    F.push({ id, g, sev, kind, title, action, why, tab, score: sev * 10 + (kind === "fakt" ? 2 : 0) });
  const wk = new Date(now + 7 * 864e5).toLocaleDateString("sv-SE");
  const od = open.filter((x) => x.due && x.due < t);
  if (od.length)
    add(
      "t-od",
      "task",
      3,
      "fakt",
      pl(od.length, "Aufgabe", "Aufgaben") + " überfällig",
      "Erledige sie oder setze realistische neue Fristen.",
      od.slice(0, 5).map((x) => `${x.title}: Frist ${fmt(x.due)}, ${ago(x.due)} Tage überschritten`),
      "tasks",
    );
  const hi = open.filter((x) => x.prio === "hoch");
  if (hi.length > 5)
    add(
      "t-focus",
      "task",
      2,
      "fakt",
      "Zu viele Aufgaben mit hoher Priorität",
      "Wähle höchstens 3 aus und stufe den Rest herab.",
      [hi.length + " offene Aufgaben haben die Priorität „hoch“."],
      "tasks",
    );
  const hn = open.filter((x) => x.prio === "hoch" && !x.due);
  if (hn.length)
    add(
      "t-hn",
      "task",
      1,
      "fakt",
      pl(hn.length, "wichtige Aufgabe", "wichtige Aufgaben") + " ohne Frist",
      "Lege Fristen fest.",
      hn.slice(0, 5).map((x) => x.title),
      "tasks",
    );
  const st = open.filter((x) => now - (x.updatedAt || now) > 14 * 864e5);
  if (st.length)
    add(
      "t-st",
      "task",
      1,
      "fakt",
      pl(st.length, "Aufgabe", "Aufgaben") + " seit über 14 Tagen offen",
      "Erledige, plane oder streiche sie.",
      st.slice(0, 5).map((x) => `${x.title}: ${Math.floor((now - x.updatedAt) / 864e5)} Tage offen`),
      "tasks",
    );
  if (open.length && !open.some((x) => x.due && x.due >= t && x.due <= wk))
    add(
      "t-wk",
      "task",
      1,
      "fakt",
      "Für die nächsten 7 Tage ist nichts geplant",
      "Gib mindestens einer Aufgabe eine Frist in dieser Woche.",
      ["Keine offene Aufgabe hat eine Frist bis " + fmt(wk) + "."],
      "tasks",
    );
  const miss = GAPS.filter((c) => !act.some((m) => m.cat === c));
  if (miss.length)
    add(
      "g-gap",
      "memory",
      miss.length >= 4 ? 2 : 1,
      "fakt",
      "Im Gedächtnis fehlt Wissen",
      "Trage zuerst die wichtigsten Grundlagen ein: " + miss.slice(0, 3).join(", ") + ".",
      ["Keine Einträge in: " + miss.join(", ")],
      "memory",
    );
  const un = act.filter((m) => m.status === "unknown");
  if (un.length)
    add(
      "g-un",
      "memory",
      1,
      "fakt",
      pl(un.length, "Eintrag", "Einträge") + " mit unbekanntem Status",
      "Kläre sie und setze ✅ oder 💭.",
      un.slice(0, 5).map((m) => m.title),
      "memory",
    );
  const nr = act.filter((m) => m.cat === "Entscheidung" && !m.result && ago(m.date) > 14);
  if (nr.length)
    add(
      "g-nr",
      "memory",
      2,
      "fakt",
      pl(nr.length, "Entscheidung", "Entscheidungen") + " ohne Ergebnis",
      "Trage ein, was daraus geworden ist. So bleibt nachvollziehbar, was gewirkt hat – auch für die KI, die dein Gedächtnis als Grundlage nutzt.",
      nr.slice(0, 5).map((m) => `${m.title}: ${ago(m.date)} Tage ohne Ergebnis`),
      "memory",
    );
  const eo = act.filter((m) => m.status === "estimate" && ago(m.date) > 60);
  if (eo.length)
    add(
      "g-eo",
      "memory",
      1,
      "fakt",
      pl(eo.length, "Einschätzung", "Einschätzungen") + " seit über 60 Tagen ungeprüft",
      "Prüfe, ob sie noch stimmen, und bestätige oder ändere sie.",
      eo.slice(0, 5).map((m) => m.title),
      "memory",
    );
  const oo = [],
    nv = [];
  // Kennzahlen, die automatisch aus der Verwaltung kommen (Wert in den letzten 3 Tagen): keine Eingabe-Hinweise
  const used = S.metrics.filter((m) => m.entries.some((e) => !e.deleted && e.status !== "old")).length;
  const autoFed = (m) => !!(KPI_ON() && m.entries.some((e) => !e.deleted && isVw(e) && ago(e.date) <= 3));
  for (const m of S.metrics) {
    const c = cur(m),
      o = oldE(m),
      v = valid(m);
    if (!c && KPI_ON() && m.entries.some((e) => !e.deleted && isVw(e))) continue; // Verwaltung liefert, nur kurz leer
    if (!c) {
      if (o && m.key !== "reg_hist") oo.push(`${m.name}: nur früherer Stand (${num(o.value)}, ca.)`); // historische Werte nie „veraltet“
      else if (!m.entries.some((e) => !e.deleted) && m.goal === "" && used >= 3) continue; // nie genutzt, kein Ziel: nicht dauernd nachfragen
      else nv.push(m.name);
      continue;
    }
    const d = ago(c.date);
    if (d > 14 && !autoFed(m))
      add(
        "m-st-" + m.key,
        "metric",
        1,
        "fakt",
        m.name + ": Wert seit " + d + " Tagen nicht aktualisiert",
        "Aktualisiere den Wert.",
        [`Letzter Wert ${num(c.value)} vom ${fmt(c.date)}.`],
        null,
      );
    const g = Number(m.goal);
    if (m.goal !== "" && g > 0 && m.dir === "up" && c.value < g) {
      const gap = Math.round((1 - c.value / g) * 100);
      add(
        "m-go-" + m.key,
        "metric",
        gap > 25 ? 2 : 1,
        "fakt",
        `${m.name}: ${gap} % unter dem Ziel`,
        "Plane eine Maßnahme, die diese Zahl gezielt erhöht.",
        [`Aktuell ${num(c.value)} (${fmt(c.date)}), Ziel ${num(g)}.`, typeof datenlage === "function" ? datenlage(m).text : ""].filter(Boolean),
        null,
      );
    }
    if (m.dir !== "neutral" && v.length >= 4) {
      const l = v.slice(-4).map((e) => e.value),
        dn = l[0] > l[1] && l[1] > l[2] && l[2] > l[3],
        up = l[0] < l[1] && l[1] < l[2] && l[2] < l[3];
      if ((m.dir === "up" && dn) || (m.dir === "down" && up)) {
        // ab 2.52: tatsächliche Zahl der ungünstigen Schritte in Folge (vorher fest „seit 3 Messungen“)
        let n = 0;
        for (let i = v.length - 1; i > 0 && (dn ? v[i].value < v[i - 1].value : v[i].value > v[i - 1].value); i--) n++;
        add(
          "m-tr-" + m.key,
          "metric",
          2,
          "fakt",
          `${m.name}: ${dn ? "sinkt" : "steigt"} ${n}× in Folge (${n + 1} Messungen)`,
          "Prüfe, was sich in dieser Zeit geändert hat. Für die Ursache nutze die Tiefenanalyse.",
          [`Letzte Werte: ${v.slice(-(n + 1)).map((e) => num(e.value)).join(" → ")}.`, "Das Muster ist belegt, der Grund ist unbekannt."],
          "ai",
        );
        continue;
      }
    }
    const c7 = cmp(m, 7);
    if (c7 && c7.p != null && ((m.dir === "up" && c7.p <= -10) || (m.dir === "down" && c7.p >= 20)))
      add(
        "m-7-" + m.key,
        "metric",
        2,
        "fakt",
        `${m.name}: ${cs(c7)} in 7 Tagen`,
        "Prüfe, was sich geändert hat. Für die Ursache nutze die Tiefenanalyse.",
        [
          `Aktuell ${num(c.value)} (${fmt(c.date)}).`,
          `Datenbasis: ${v.length} Werte.`,
          "Das Muster ist belegt, der Grund ist unbekannt.",
        ],
        "ai",
      );
  }
  if (oo.length)
    add(
      "m-old",
      "metric",
      2,
      "fakt",
      pl(oo.length, "Kennzahl", "Kennzahlen") + " nur mit früherem Stand",
      "Trage den aktuellen Wert ein. Später kommt er automatisch aus der Verwaltung.",
      oo,
      null,
    );
  if (nv.length)
    add(
      "m-nv",
      "metric",
      1,
      "fakt",
      pl(nv.length, "Kennzahl", "Kennzahlen") + " ohne Wert",
      "Trage die wichtigsten ein oder warte auf die automatische Übernahme.",
      nv.slice(0, 6),
      null,
    );
  ratioFindings(add);
  const u = S.meetup,
    su = S.metrics.find((x) => x.key === "signups"),
    sc = su && cur(su);
  if (!u.date && !u.place)
    add(
      "mt-no",
      "meetup",
      1,
      "fakt",
      "Kein nächstes Meetup angelegt",
      "Lege Datum, Ort und Ziel an (Karte auf der Startseite).",
      ["Die Meetup-Karte ist leer."],
      null,
    );
  else {
    const dy = u.date ? Math.round((new Date(u.date + "T12:00") - new Date(t + "T12:00")) / 864e5) : null,
      ms = [!u.date && "Datum", !u.place && "Ort", u.goal === "" && "Ziel"].filter(Boolean);
    if (dy != null && dy < 0)
      add(
        "mt-past",
        "meetup",
        1,
        "fakt",
        "Das eingetragene Meetup liegt in der Vergangenheit",
        "Trage Teilnehmer und Ergebnis ein und lege das nächste Meetup an.",
        ["Datum: " + fmt(u.date) + "."],
        null,
      );
    else {
      if (ms.length)
        add(
          "mt-ms",
          "meetup",
          dy != null && dy <= 30 ? 2 : 1,
          "fakt",
          "Meetup: Angaben fehlen (" + ms.join(", ") + ")",
          "Ergänze die fehlenden Angaben.",
          ["Fehlt: " + ms.join(", ") + "."],
          null,
        );
      const g = Number(u.goal);
      if (dy != null && dy <= 14 && g > 0) {
        if (!sc)
          add(
            "mt-nd",
            "meetup",
            2,
            "fakt",
            `Meetup in ${dy} Tagen: Anmeldezahl unbekannt`,
            "Trage den Wert bei „Anmeldungen pro Meetup“ ein.",
            ["Es liegt kein aktueller Wert vor."],
            null,
          );
        else {
          const nd = dy <= 3 ? 0.9 : dy <= 7 ? 0.75 : 0.5;
          if (sc.value < g * nd)
            add(
              "mt-pace",
              "meetup",
              3,
              "annahme",
              `Meetup in ${dy} Tagen: Anmeldungen hinter dem Richtwert`,
              "Starte jetzt eine gezielte Erinnerung oder Einladungsrunde.",
              [
                `Aktuell ${num(sc.value)} von Ziel ${num(g)} (${fmt(sc.date)}).`,
                `Richtwert: ${Math.round(nd * 100)} % des Ziels bei ${dy <= 3 ? 3 : dy <= 7 ? 7 : 14} Tagen vorher.`,
                "Der Richtwert ist eine Annahme. Mit genug Meetups lernt die App ihn aus deinen Daten.",
              ],
              "ai",
            );
        }
      }
    }
  }
  // Keine Erinnerung an manuelle Backups (Entscheidung des Gründers). Gemeldet wird nur, wenn die automatische Sicherung ausfällt.
  if ((S.memory.length || S.tasks.length) && (!LASTSNAP || ago(LASTSNAP) > 2))
    add("sys-snap", "system", 2, "fakt", "Automatische Sicherung funktioniert nicht", "Öffne „Mehr › Diagnose“ und prüfe den Speichertest.", [LASTSNAP ? "Letzter automatischer Sicherungspunkt: " + fmt(LASTSNAP) + "." : "Noch kein automatischer Sicherungspunkt vorhanden."], "more");
  /* Instagram-Studio: erkennt selbstständig, wann Marketing-Arbeit ansteht */
  if (S.studio) {
    const SP = livePosts(),
      nm = nextMonth(t.slice(0, 7)),
      in7 = addDays(t, 7);
    // ab 2.39: fehlende Region nicht doppelt melden, wenn sie aus bestätigtem Wissen übernommen werden kann (Hinweis kx-region)
    const miss = brandMissing().filter((x) => !(x === "Region" && typeof kxRegion === "function" && kxRegion()));
    if (miss.length) add("ig-brand", "studio", 1, "fakt", "Markenprofil für Instagram unvollständig", "Ergänze in Insta: " + miss.join(", ") + ".", ["Ohne diese Angaben verweisen Beiträge nur auf die Website."], "studio");
    if (Number(t.slice(8)) >= 20 && !SP.some((p) => (p.date || "").startsWith(nm)))
      add("ig-plan", "studio", 1, "fakt", "Instagram-Plan für " + new Date(nm + "-15T12:00").toLocaleDateString("de-DE", { month: "long" }) + " fehlt", "Erstelle in Insta den Monatsplan.", ["Für den nächsten Monat ist noch kein Beitrag geplant."], "studio");
    const wait = SP.filter((p) => p.status === "entwurf" && p.date && p.date >= t && p.date <= in7);
    // ab 2.37: wartende Entwürfe sind erst dringend, wenn der erste Termin in ≤ 2 Tagen liegt (vorher normale offene Freigabe)
    if (wait.length) {
      const nd = wait.reduce((a, p) => (p.date < a ? p.date : a), wait[0].date),
        fr = Math.round((new Date(nd + "T12:00") - new Date(t + "T12:00")) / 864e5);
      add("ig-wait", "studio", fr <= 2 ? 2 : 1, "fakt", (wait.length === 1 ? "1 Instagram-Beitrag wartet" : wait.length + " Instagram-Beiträge warten") + " auf Freigabe", fr <= 2 ? "Prüfe und gib sie in Insta frei – der erste ist " + (fr === 0 ? "heute" : fr === 1 ? "morgen" : "übermorgen") + " geplant." : "Freigabe bis " + fmt(addDays(nd, -1)) + " genügt (erster Termin " + fmt(nd) + ").", wait.slice(0, 5).map((p) => `${fmt(p.date)}: ${p.title}`), "studio");
      F[F.length - 1].frist = fr;
    }
    else if (!SP.some((p) => p.date && p.date >= t && p.date <= in7 && p.status !== "abgelehnt"))
      add("ig-none", "studio", 1, "fakt", "Keine Instagram-Beiträge für die nächsten 7 Tage", "Erstelle Beiträge in Insta.", ["Für die nächsten 7 Tage ist nichts geplant."], "studio");
    // ab 2.38: Entwürfe mit vergangenem Termin sammeln sich nicht an – zeitgebundene archivieren, zeitlose neu einplanen
    const alt = SP.filter((p) => p.status === "entwurf" && p.date && p.date < t && !p.demo);
    if (alt.length) add("ig-alt", "studio", 1, "fakt", pl(alt.length, "Instagram-Entwurf", "Instagram-Entwürfe") + " mit vergangenem Termin", "Vorbereitet: zeitgebundene (Meetup, Rückblick) archivieren, zeitlose auf die nächsten freien Termine legen.", alt.slice(0, 4).map((p) => `${fmt(p.date)}: ${p.title}`), "studio");
    const due = SP.filter((p) => p.status === "freigegeben" && p.date && p.date <= t);
    if (due.length) add("ig-due", "studio", 2, "fakt", (due.length === 1 ? "1 freigegebener Beitrag ist" : due.length + " freigegebene Beiträge sind") + " zur Veröffentlichung fällig", "In Insta öffnen → „Teilen (Instagram)“ → danach „Als veröffentlicht markieren“.", due.slice(0, 5).map((p) => `${fmt(p.date)} ${p.time}: ${p.title}`), "studio");
    const unr = SP.filter((p) => p.status === "veroeffentlicht" && !p.metrics && p.publishedAt && now - p.publishedAt > 3 * 864e5);
    if (unr.length) add("ig-rate", "studio", 1, "fakt", (unr.length === 1 ? "1 veröffentlichter Beitrag" : unr.length + " veröffentlichte Beiträge") + " ohne Ergebnisse", "Trage Reichweite und Interaktionen ein – daraus lernt die Planung.", unr.slice(0, 5).map((p) => p.title), "studio");
  }
  /* Technische Selbstüberwachung: Datenkonflikte und Fehler im technischen Protokoll */
  const oc = openConflicts();
  if (oc.length)
    add(
      "sys-cf",
      "system",
      3,
      "fakt",
      pl(oc.length, "Datenkonflikt", "Datenkonflikte") + " beim Zusammenführen",
      "Entscheide unter „Mehr › Datenkonflikte“, welche Version gilt. Bis dahin gilt die neuere.",
      ["Derselbe Eintrag wurde auf zwei Geräten unterschiedlich geändert.", "Keine Version wurde gelöscht."],
      "more",
    );
  // ab 2.37: Fehler nach gemeinsamer Ursache gebündelt; vorübergehende (seit 24 Std. nicht mehr aufgetreten) schließen
  // sich selbst – gemeldet wird nur, was noch besteht
  const B = fehlerBuendel(now),
    akt = B.filter((b) => !b.vorbei),
    beob = B.filter((b) => b.zustand === "beobachtet");
  if (akt.length) {
    const n = akt.reduce((k, b) => k + b.n, 0);
    add(
      "sys-err",
      "system",
      akt.some((b) => b.n >= 3) ? 2 : 1,
      "fakt",
      n + (n === 1 ? " technischer Fehler" : " technische Fehler") + " in den letzten 7 Tagen" + (akt.length < n ? " (" + pl(akt.length, "Ursache", "Ursachen") + ")" : ""),
      "Öffne „Mehr › Diagnose“ und kopiere den Diagnosebericht für einen Reparaturauftrag.",
      [...akt.slice(0, 3).map((b) => b.titel + ": " + b.n + "× – zuletzt " + new Date(b.last).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) + " (" + b.codes.join(", ") + ")"), ...fehlerZustandZeilen(B.filter((b) => b.vorbei))],
      "more",
    );
  }
  else if (beob.some((b) => b.n >= 3))
    add("sys-err", "system", 1, "fakt", pl(beob.length, "technische Störung", "technische Störungen") + " nicht erneut beobachtet – Behebung nicht belegt", "Kein Handlungsbedarf, solange sie nicht wiederkommt. Ein Beleg (z. B. erfolgreiche Synchronisierung) schließt den Hinweis.", fehlerZustandZeilen(B.filter((b) => b.vorbei)), "more");
  measureFindings(add, t); // Erfolgskontrolle freigegebener Maßnahmen
  longTrendFindings(add, F); // schleichende Entwicklungen über 60–120 Tage (ab 2.16)
  monthReviewFinding(add); // Monatsrückblick am Monatsanfang (ab 2.16)
  // Geplante KI-Aufgaben: ausgeblieben oder Problem gemeldet (nur belegte Zustände)
  for (const a of typeof AUTO_STATE !== "undefined" ? AUTO_STATE : [])
    if (a.state === "ausgeblieben" || a.state === "fehler")
      add("sys-auto-" + a.id, "system", 2, "fakt", "Geplante Aufgabe „" + a.name + "“: " + (a.state === "fehler" ? "Problem gemeldet" : "Ausführung ausgeblieben"), "Unter „Mehr › Autonomie“ ansehen. Häufige Ursache: Kontingent des Claude-Abos erschöpft oder Aufgabe pausiert.", [a.label, a.lastOk ? "Letzter belegter Erfolg: " + new Date(a.lastOk.at).toLocaleDateString("de-DE") : "Noch kein belegter Erfolg"], "more");
  // Anbindung der Verwaltung gestört (nur wenn eingerichtet)
  const kf = typeof kpiFinding === "function" ? kpiFinding() : null;
  if (kf) add("sys-kpi", "system", 2, "fakt", kf.title, kf.detail, ["Mehr › Verwaltung"], "more");
  // ab 2.59: Fehler der automatischen Prüfläufe (Produktion offen oder wiederkehrend) – ohne GitHub ansehen zu müssen
  const cif = typeof ciBefund === "function" ? ciBefund() : null;
  if (cif) add("sys-ci", "system", cif.sev, "fakt", cif.title, cif.detail, ["Mehr › Diagnose › Automatische Prüfläufe"], "more");
  const agf = typeof agentFinding === "function" ? agentFinding() : null;
  if (agf) add("sys-agent", "system", agf.sev, "fakt", agf.title, agf.detail, ["Mehr › Hintergrund-Agent"], "more");
  const sf = typeof syncFinding === "function" ? syncFinding() : null;
  if (sf) add("sys-sync", "system", sf.sev, "fakt", sf.title, sf.detail, ["Mehr › Synchronisierung"], "more");
  const scf = typeof syncChatFinding === "function" ? syncChatFinding() : null;
  if (scf) add("sys-sync-chat", "system", scf.sev, "fakt", scf.title, scf.detail, ["Mehr › Synchronisierung"], "more");
  const stf = typeof syncTrendFinding === "function" ? syncTrendFinding() : null;
  if (stf) add("sys-sync-trend", "system", stf.sev, "fakt", stf.title, stf.detail, ["Mehr › Synchronisierung"], "more");
  if (typeof memFindings === "function") memFindings(add); // Gedächtniseinträge ohne Inhalt (ab 2.22, nie automatisch ergänzt)
  if (typeof finFindings === "function") finFindings(add); // Finanzen (ab 2.21, nur mit eigenen Einträgen)
  if (typeof decFindings === "function") decFindings(add);
  if (typeof mabFindings === "function") mabFindings(add); // ab 2.33: Monatsabschluss bereit, offene Finanz-Entwürfe // Entscheidungen (ab 2.31): Prüftermine, lange offen, Trefferquote
  if (typeof datenFindings === "function") datenFindings(add); // ab 2.34: Stripe/Besucherzahlen veraltet, Auffälligkeiten
  if (typeof incidentFinding === "function") incidentFinding(add); // Störung an Claude gemeldet (ab 2.16)
  if (typeof kxFindings === "function") kxFindings(add); // ab 2.38: bereichsübergreifende Lücken (Markenprofil ↔ Unternehmenswissen, Phase)
  let mk = meetupKonflikt(S, t);
  // nur Meetup-Karte gegen Verwaltung: dafür gibt es den genaueren Hinweis mt-verw (gleiche Regel: nichts wird überschrieben)
  if (mk && mk.G.every((g) => g.Q.every((q) => q.quelle === "Meetup-Karte" || /^Verwaltung/.test(q.quelle)))) mk = null;
  const md = typeof kpiMeetupFinding === "function" && !(mk && mk.G.some((g) => g.Q.some((q) => /^Verwaltung/.test(q.quelle)))) ? kpiMeetupFinding() : null;
  if (md) add("mt-verw", "meetup", 2, "fakt", md.title, md.detail, ["Quelle: Kennzahlen aus der Verwaltung"], null);
  // ab 2.43: Meetup-Datum aus allen Quellen abgleichen – nie automatisch überschreiben, die Entscheidung bleibt beim Gründer
  if (mk) add("mt-konflikt", "meetup", 2, "fakt", mk.title, mk.detail, mk.why, "meetup");
  const sg = S.suggest || {},
    hasT = (id) => S.tasks.some((x) => !x.done && !x.deleted && x.fid === id),
    // ab 2.36.1: vor kurzem (7 Tage) als Aufgabe erledigt → erst wieder zeigen, wenn das Problem danach weiter besteht
    solved = (f) => f.sev < 3 && S.tasks.some((x) => x.done && !x.deleted && x.fid === f.id && x.doneAt && now - x.doneAt < 7 * 864e5);
  return recRefine(
    F.filter((f) => {
      const s = sg[f.id];
      // Ausgeblendet bis zum Datum; „Nicht relevant“ zusätzlich nur bei gleicher oder geringerer Dringlichkeit
      const hidden = s && (s.until > t || (s.mode === "nope" && s.sev != null && f.sev <= s.sev));
      return !hidden && !hasT(f.id) && !solved(f);
    }),
  ).sort((a, b) => b.score - a.score);
}

/* ---------- ab 2.36.1: Empfehlungen verfeinern (feste Regeln, keine zusätzliche KI-Anfrage) ----------
   1. Bedeutung statt Wortlaut: Begriffe werden auf Themen abgebildet (z. B. „Einladungsrunde“, „einladen“, „Einladungen“
      → einladen). Inhaltlich gleiche Hinweise werden zusammengefasst: der dringlichere bleibt, der andere zeigt auf ihn (dupOf).
   2. Voraussetzungen: Einladungs- und Erinnerungsrunden warten, solange beim anstehenden Meetup der Ort fehlt oder die
      Kunden-App bekanntermaßen noch nicht veröffentlicht ist (wait). Der Hinweis bleibt sichtbar unter „Alle Hinweise“.
   3. Art: Problem, fehlende Information, Annahme oder Vorschlag (art) – getrennt von Fakt/Annahme (Beleglage).
   4. Veraltet: unverändert seit über 21 Tagen sichtbar → gekennzeichnet (stale) und nicht mehr unter den wichtigsten drei,
      außer bei hoher Dringlichkeit. Verschwindet ein Hinweis, beginnt die Zählung bei seiner Wiederkehr neu. */
const REC_THEMEN = [
  [/einlad|invite/, "einladen"],
  [/erinner|reminder|nachfass/, "erinnern"],
  [/reaktiv|inaktiv/, "reaktivieren"],
  [/anmeld|registrier|sign/, "anmelden"],
  [/meetup|treffen|veranstalt|event/, "meetup"],
  [/instagram|beitr[aä]g|post|story|reel/, "instagram"],
  [/frist|fällig|überfällig|termin/, "frist"],
  [/aufgabe/, "aufgabe"],
  [/kennzahl|wert|messung/, "kennzahl"],
  [/einnahm|ausgab|umsatz|zahlung|finanz|kosten|stripe/, "finanzen"],
  [/absag|nichterschein|no-?show/, "absage"],
  [/ort\b|location|raum/, "ort"],
  [/konflikt/, "konflikt"],
  [/entscheid/, "entscheidung"],
  [/gedächtnis|wissen|einschätzung/, "wissen"],
  [/sync|synchron/, "sync"],
];
function recThemen(txt) {
  const w = String(txt || "").toLowerCase(),
    out = new Set();
  for (const [re, k] of REC_THEMEN) if (re.test(w)) out.add(k);
  return out;
}
/* gleiche Absicht: gleiche Themen (mindestens zwei, ≥ 75 % Überschneidung) oder sehr ähnlicher Titel */
function sameIntent(a, b) {
  if (typeof similarTitle === "function" && similarTitle(a, b)) return true;
  const A = recThemen(a),
    B = recThemen(b);
  if (A.size < 2 || B.size < 2) return false;
  const n = [...A].filter((x) => B.has(x)).length;
  return n >= 2 && n / Math.max(A.size, B.size) >= 0.75;
}
/* Kunden-App veröffentlicht? true/false aus Agent-Überwachung (App Store gefunden) oder bestätigtem Gedächtniseintrag; sonst null */
/* ab 2.40: eine Quelle für den Stand der Kunden-App (kxAppStand mit Belegen); true = mindestens technisch im Store */
function kundenAppLive() {
  if (typeof kxAppStand !== "function") return null;
  const A = kxAppStand(S);
  return A.stufe === "unbekannt" ? null : KX_APP_STUFEN[A.stufe].r >= 4;
}
const REC_ART = { problem: "Problem", info: "Fehlende Info", annahme: "Annahme", vorschlag: "Vorschlag" };
let FSEEN = null;
function recRefine(F) {
  const t = today();
  // Art
  for (const f of F) {
    const tx = f.title + " " + f.action;
    f.art =
      f.kind === "annahme"
        ? "annahme"
        : /fehl|unbekannt|kein(e|en)? (wert|angabe|nächstes)|ohne (frist|ergebnis|wert|inhalt)|nicht angelegt|noch nicht|unvollständig/i.test(f.title)
          ? "info"
          : f.sev >= 2
            ? "problem"
            : "vorschlag";
    f.themen = recThemen(tx);
  }
  // Voraussetzungen
  const u = S.meetup || {},
    dy = u.date ? Math.round((new Date(u.date + "T12:00") - new Date(t + "T12:00")) / 864e5) : null,
    ortFehlt = !u.place && (dy == null || dy >= 0),
    app = kundenAppLive();
  for (const f of F) {
    const runde = f.themen.has("einladen") || f.themen.has("erinnern") || f.themen.has("reaktivieren");
    if (!runde || f.g === "task") continue;
    if (ortFehlt && (f.g === "meetup" || f.themen.has("meetup"))) f.wait = "Erst den Ort des Meetups festlegen – eine Einladung ohne Ort wirkt nicht.";
    else if (app === false && f.g !== "meetup") f.wait = "Erst wenn die Kunden-App veröffentlicht ist – vorher erreicht eine Einladungsrunde niemanden in der App.";
  }
  // Die Voraussetzung selbst wird wichtiger, wenn andere Hinweise auf sie warten
  if (F.some((f) => f.wait && /Ort/.test(f.wait))) for (const f of F) if (f.id === "mt-ms" || f.id === "mt-no") (f.score += 5), (f.unlocks = true);
  // Zusammenfassen (stärkerer zuerst)
  const by = [...F].sort((a, b) => b.score - a.score);
  for (let i = 0; i < by.length; i++) {
    const f = by[i];
    if (f.dupOf) continue;
    for (let j = i + 1; j < by.length; j++) {
      const g = by[j];
      if (g.dupOf || g.g === "task" || f.g === "task" || /^ms-/.test(g.id)) continue;
      if (sameIntent(f.title + ": " + f.action, g.title + ": " + g.action)) {
        g.dupOf = f.id;
        (f.merged = f.merged || []).push(g.title);
      }
    }
  }
  // ab 2.37: Termin in Tagen (Meetup, Instagram-Entwurf) und Dringlichkeitsklasse (dringend, offen, langfristig)
  for (const f of F) {
    if (f.g === "meetup" && dy != null && dy >= 0 && f.frist == null) f.frist = dy;
  }
  try {
    if (!FSEEN) FSEEN = JSON.parse(localStorage.getItem("vl-fseen") || "{}") || {};
    const next = {};
    for (const f of F) {
      next[f.id] = FSEEN[f.id] || t;
      const d = Math.round((new Date(t + "T12:00") - new Date(next[f.id] + "T12:00")) / 864e5);
      if (d > 21) f.stale = d;
    }
    const a = JSON.stringify(next);
    if (a !== JSON.stringify(FSEEN)) localStorage.setItem("vl-fseen", a);
    FSEEN = next;
  } catch (e) {}
  // ab 2.38: Gelerntes (übernommen, erneut aufgetreten, zurückgestellt, abgelehnt, frühere Wirkung) beeinflusst Rang und Klasse
  if (typeof lernAnwenden === "function") lernAnwenden(F);
  if (typeof lsgKlasse === "function") for (const f of F) f.klasse = lsgKlasse(f);
  return F;
}
/* KI-Vorschläge aus mehreren Wochenanalysen: inhaltlich gleiche Punkte nur einmal (der neueste bleibt),
   Punkte, die es schon als offene Aufgabe gibt, werden markiert. Gespeichertes bleibt unverändert. */
function proposalsDeduped() {
  if (typeof PROPOSALS === "undefined" || !Array.isArray(PROPOSALS)) return [];
  const seen = [],
    open = liveTasks().filter((x) => !x.done);
  return [...PROPOSALS]
    .sort((a, b) => b.at - a.at)
    .map((pr) => ({
      ...pr,
      items: pr.items
        .filter((it) => {
          if (seen.some((s) => sameIntent(s, it.title))) return false;
          seen.push(it.title);
          return true;
        })
        .map((it) => {
          const d = open.find((y) => sameIntent(y.title, it.title));
          return d ? { ...it, dup: d.title } : it;
        }),
    }))
    .filter((pr) => pr.items.length);
}
/* ab 2.43: alle Wochenanalysen zu EINER nachvollziehbaren Liste zusammenführen – neu, wiederholt (seit wann, wie oft),
   nicht mehr vorgeschlagen (veraltet, standardmäßig nicht angehakt). Wiederholtes Vertagen ist keine Lösung: ab dem
   dritten Mal wird ausdrücklich eine Entscheidung verlangt. */
function proposalsMerged() {
  if (typeof PROPOSALS === "undefined" || !Array.isArray(PROPOSALS) || !PROPOSALS.length) return null;
  const P = [...PROPOSALS].sort((a, b) => b.at - a.at);
  const open = liveTasks().filter((x) => !x.done);
  const L = [];
  for (const pr of P)
    for (const it of pr.items || []) {
      const g = L.find((x) => sameIntent(x.title, it.title));
      if (g) {
        g.mal++;
        g.seit = Math.min(g.seit, pr.at);
      } else L.push({ ...it, after: null, mal: 1, seit: pr.at, neuste: pr.at, ausNeuester: pr.id === P[0].id });
    }
  if (!L.length) return null;
  const items = L.map((it, i) => {
    const d = open.find((y) => sameIntent(y.title, it.title));
    return { ...it, n: i + 1, neu: it.mal === 1 && it.ausNeuester, veraltet: !it.ausNeuester, ...(d ? { dup: d.title } : {}) };
  });
  // ab 2.45: weniger, dafür wichtigere Vorschläge. Wiederholungen werden vorhandenen Aufgaben zugeordnet, nicht mehr
  // vorgeschlagene archiviert (nicht gelöscht – Gespeichertes bleibt), Erledigtes nicht erneut vorgelegt; Rest nach Wert
  // geordnet, Abhängigkeiten erkannt (z. B. Einladung erst nach Ortswahl). Höchstens 5 stehen vorn.
  const erledigt = (T0 => (T0.tasks || []).filter((y) => y.done && !y.deleted && (y.doneAt || y.updatedAt || 0) > Date.now() - 60 * 864e5))(S);
  for (const it of items) {
    const e = erledigt.find((y) => sameIntent(y.title, it.title));
    if (e) it.erledigt = e.title;
  }
  const wert = (it) => ({ hoch: 3, mittel: 2, niedrig: 1 })[it.prio] + (it.decision ? 1 : 0) + (it.mal > 1 ? 1 : 0) + (it.due && it.due <= addDays(today(), 14) ? 1 : 0) || 1;
  const offen = items.filter((x) => !x.dup && !x.veraltet && !x.erledigt).sort((a, b) => wert(b) - wert(a));
  const VOR = /\b(ort|location|termin|datum|veranstaltungsort)\b.*\b(festleg\w*|klären|kläre|wählen|wähle|finden|finde|buchen|reservier\w*|bestätig\w*)\b|\b(festleg\w*|klären|wählen|finden|buchen|reservier\w*|bestätig\w*)\b.*\b(ort|location|termin|datum)\b/i;
  const NACH = /\b(einlad\w*|ankündig\w*|beitrag|post|reel|story|werb\w*|flyer|einladungsrunde)\b/i;
  const vor = offen.find((x) => VOR.test(x.title));
  for (const it of offen) if (vor && it !== vor && NACH.test(it.title) && !it.after) (it.after = vor.n), (it.abh = "erst nach „" + vor.title + "“");
  const aktiv = offen.slice(0, 5),
    weitere = offen.slice(5);
  return { id: "__alle", ids: P.map((x) => x.id), at: P[0].at, quellen: P.map((x) => x.at), items, aktiv, weitere, zugeordnet: items.filter((x) => x.dup && !x.veraltet), archiviert: items.filter((x) => x.veraltet), erledigt: items.filter((x) => x.erledigt && !x.dup && !x.veraltet), neu: items.filter((x) => x.neu).length, wiederholt: items.filter((x) => x.mal > 1).length, veraltet: items.filter((x) => x.veraltet).length };
}
/* ---------- ab 2.43: Meetup-Datum aus mehreren Quellen ----------
   Ursache der Meldung 09.12 / 12.12 / 18.12: Meetup-Karte, Gedächtnis, Aufgaben und Instagram-Entwürfe nannten verschiedene
   Daten, nichts glich sie ab. Regel: neuere Angaben werden nie durch ältere ersetzt; die App überschreibt NICHTS
   selbstständig – sie zeigt alle Angaben mit Änderungszeit und nennt die zuletzt geänderte als wahrscheinlich gültig. */
const MT_DATUM_RE = /\b(\d{1,2})\.(\d{1,2})\.(?:(\d{4}|\d{2})\b)?/g;
function mtDaten(text, t = today()) {
  const out = [],
    ref = new Date(t + "T12:00");
  for (const m of String(text || "").matchAll(MT_DATUM_RE)) {
    const d = +m[1],
      mo = +m[2];
    if (d < 1 || d > 31 || mo < 1 || mo > 12) continue;
    let y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : ref.getFullYear();
    // ohne Jahr: das Jahr, das dem heutigen Tag am nächsten liegt (Dezember ↔ Januar)
    if (!m[3]) {
      const c = [y - 1, y, y + 1].map((j) => [j, Math.abs(new Date(j, mo - 1, d, 12) - ref)]).sort((a, b) => a[1] - b[1]);
      y = c[0][0];
    }
    const iso = y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    if (!out.includes(iso)) out.push(iso);
  }
  return out;
}
const MT_WORT = /\b(meetup|meet-up|treffen|stammtisch)\b/i;
/* ab 2.45: zeitliche und sachliche Einordnung. Ursache der Meldung „18.12 / 30.11 / 25.11 / 27.11 / 11.12“: jedes Datum in
   einem Gedächtniseintrag mit dem Wort „Meetup“ galt als Meetup-Termin – auch das Datum einer Wochenanalyse („vom 30.11.“),
   vergangene Termine (bis 21 Tage zurück) und frühere, inzwischen geänderte Planungen. Jetzt:
   - Berichte, Analysen und Momentaufnahmen sind historisch – ihre Daten bleiben unverändert und konkurrieren nicht.
   - Ein Datum zählt nur, wenn es sachlich am Meetup hängt (z. B. „Meetup am 18.12.“), nicht als Dokument-/Berichtsdatum.
   - Vergangene Daten sind Geschichte, keine konkurrierende Planung für das nächste Meetup.
   - Angaben, die älter sind als die letzte Änderung der Meetup-Karte, sind frühere (ersetzte) Planungen.
   Widerspruch nur, wenn neuere bzw. gleich alte Angaben für denselben künftigen Termin auseinandergehen. */
const MT_BERICHT = /\b(wochen(analyse|bericht|rückblick)|analyse|bericht|rückblick|protokoll|zusammenfassung|momentaufnahme|stand vom|lagebild|auswertung)\b/i;
const MT_DOKDATUM = /\b(vom|stand|erstellt( am)?|aktualisiert( am)?|bericht|analyse|kw|woche|seit|bis)\s*$/i;
function mtMeetupDaten(text, t = today()) {
  const s = String(text || ""),
    out = [];
  for (const m of s.matchAll(MT_DATUM_RE)) {
    const vor = s.slice(Math.max(0, m.index - 60), m.index);
    if (MT_DOKDATUM.test(vor.trim().split(/[.;:,–-]\s*/).pop() + " ") || MT_DOKDATUM.test(vor.slice(-14))) continue; // Dokument- oder Berichtsdatum
    if (!MT_WORT.test(vor) && !MT_WORT.test(s.slice(m.index, m.index + 40))) continue; // nicht am Meetup verankert
    for (const d of mtDaten(m[0], t)) if (!out.includes(d)) out.push(d);
  }
  return out;
}
function meetupQuellen(T = S, t = today()) {
  const Q = [],
    min = addDays(t, -21),
    max = addDays(t, 120),
    imFenster = (d) => d >= min && d <= max;
  if (T.meetup && T.meetup.date) Q.push({ quelle: "Meetup-Karte", datum: T.meetup.date, at: T.meetup.updatedAt || 0, haupt: true });
  if (typeof KPI_MEETUP_DIFF !== "undefined" && KPI_MEETUP_DIFF && KPI_MEETUP_DIFF.verwaltung) Q.push({ quelle: "Verwaltung (Kunden-App)", datum: KPI_MEETUP_DIFF.verwaltung, at: (typeof KPI_STATE !== "undefined" && KPI_STATE && KPI_STATE.last) || 0 });
  for (const m of (T.memory || []).filter((x) => x.active !== false && !x.deleted && !x.supersededBy)) {
    const txt = (m.title || "") + " " + (m.text || "");
    if (!MT_WORT.test(txt) || /\b(abgesagt|stattgefunden|war am|rückblick)\b/i.test(txt)) continue;
    if (MT_BERICHT.test(m.title || "")) continue; // historische Momentaufnahme – bleibt unverändert, konkurriert nicht
    for (const d of mtMeetupDaten(txt, t).filter(imFenster)) Q.push({ quelle: "Gedächtnis „" + str(m.title, 50) + "“", datum: d, at: m.updatedAt || m.createdAt || 0, id: m.id });
  }
  for (const x of (T.tasks || []).filter((y) => !y.done && !y.deleted && MT_WORT.test(y.title || "")))
    for (const d of mtMeetupDaten(x.title, t).filter(imFenster)) Q.push({ quelle: "Aufgabe „" + str(x.title, 50) + "“", datum: d, at: x.updatedAt || x.createdAt || 0, id: x.id });
  const P = (T.studio && T.studio.posts) || [];
  for (const p of P.filter((y) => !y.deleted && !y.demo && y.meetupDate && /entwurf|geplant|freigegeben/.test(y.status || "") && imFenster(y.meetupDate)))
    Q.push({ quelle: "Instagram-Entwurf „" + str(p.title || "ohne Titel", 40) + "“", datum: p.meetupDate, at: p.updatedAt || 0, id: p.id });
  return Q;
}
/* Einordnung aller Angaben: aktuell gültig, frühere (ersetzte) Planung, Geschichte (vergangen), konkurrierend */
function meetupEinordnung(T = S, t = today()) {
  const Q = meetupQuellen(T, t);
  const karte = Q.find((q) => q.haupt);
  // vergangene Daten sind Geschichte; künftige abweichende Angaben konkurrieren, auch wenn sie älter sind als die Karte
  // (ein noch aktiver Gedächtniseintrag mit anderem künftigen Datum würde sonst im Chat als „nächstes Meetup“ gelten)
  const E = { aktuell: karte || null, geschichte: [], konkurrierend: [] };
  for (const q of Q) {
    if (q === karte) continue;
    if (q.datum < t) E.geschichte.push(q);
    else if (karte && q.datum === karte.datum) continue;
    else E.konkurrierend.push(q);
  }
  return E;
}
function meetupKonflikt(T = S, t = today()) {
  // ab 2.45: nur konkurrierende künftige Angaben bilden einen Widerspruch (siehe mtMeetupDaten / meetupEinordnung)
  const E = meetupEinordnung(T, t);
  const Q = [E.aktuell, ...E.konkurrierend].filter((q) => q && q.datum >= t),
    daten = [...new Set(Q.map((q) => q.datum))];
  if (daten.length < 2) return null;
  // zuletzt geänderte Angabe = wahrscheinlich gültig; ältere Angaben überschreiben nie neuere
  const neu = [...Q].sort((a, b) => b.at - a.at)[0];
  const G = daten
    .map((d) => ({ d, Q: Q.filter((q) => q.datum === d), at: Math.max(...Q.filter((q) => q.datum === d).map((q) => q.at)) }))
    .sort((a, b) => b.at - a.at);
  const z = (at) => (at ? " (geändert " + new Date(at).toLocaleDateString("de-DE") + ")" : " (Änderungszeit unbekannt)");
  return {
    title: "Meetup-Datum widersprüchlich: " + G.map((g) => fmt(g.d)).join(" / "),
    detail:
      G.map((g) => fmt(g.d) + ": " + g.Q.map((q) => q.quelle + z(q.at)).join(", ")).join(" · ") +
      ". Zuletzt geändert: " + neu.quelle + " mit " + fmt(neu.datum) + " – wahrscheinlich gültig, aber nicht automatisch übernommen. Bitte die richtige Angabe in der Meetup-Karte bestätigen und die anderen ändern.",
    why: ["Quellen: " + [...new Set(Q.map((q) => q.quelle.replace(/ „.*$/, "")))].join(", "), "Neuere Angaben werden nie durch ältere ersetzt; welche gilt, entscheidest du", ...(E.geschichte.length ? ["Nicht berücksichtigt (vergangen, Geschichte): " + E.geschichte.map((q) => fmt(q.datum)).join(", ")] : [])],
    neu,
    G,
  };
}
function pickTop(F) {
  const n = {},
    o = [];
  for (const f of F) {
    if (f.sev < 1) continue; // Hinweise ohne Dringlichkeit nur unter „Alle Hinweise“
    if (f.dupOf || f.wait || (f.stale && f.sev < 3)) continue; // ab 2.36.1: zusammengefasst, wartet oder veraltet
    if (o.length >= 3) break;
    if ((n[f.g] || 0) < 2) {
      o.push(f);
      n[f.g] = (n[f.g] || 0) + 1;
    }
  }
  // ab 2.17: eine fällige, dringliche Maßnahmen-Auswertung bleibt immer sichtbar (sonst lernt die App nichts daraus)
  const ms = F.find((f) => /^ms-/.test(f.id) && f.sev >= 2);
  if (ms && !o.includes(ms)) o.length >= 3 ? (o[o.length - 1] = ms) : o.push(ms);
  return o;
}
/* fCard (Darstellung eines Befunds) liegt in js/advice.js */
function topHtml(skip) {
  // ab 2.36: Befunde, die die Startseite schon an anderer Stelle im Detail zeigt (z. B. überfällige Aufgaben), nicht doppelt
  // ab 2.36.1: zusammengefasste Hinweise erscheinen nur noch in ihrem Haupthinweis
  const F = findings().filter((f) => !f.dupOf && !(skip && skip.size && skip.has(f.id))),
    top = pickTop(F);
  return (
    (top.length
      ? top.map(fCard).join("")
      : '<div class="card rec ok">Aktuell kein Handlungsbedarf erkannt.</div>') +
    (F.length > top.length
      ? `<div class="row"><button class="s" data-a="all">${showAll ? "Weniger anzeigen" : "Alle Hinweise (" + F.length + ")"}</button></div>` +
        (showAll
          ? F.filter((f) => !top.includes(f))
              .map(fCard)
              .join("")
          : "")
      : "")
  );
}
