/* Diagnose, Konfliktanzeige und Backup-Dialoge */
let PREIMP = null, // Rückgängig-Punkt vor dem letzten Import oder der letzten Wiederherstellung
  PENDING = null; // geprüfter Backup-Text, der auf Bestätigung wartet

const COLL = { chats: "KI-Chat", chatMsgs: "Chat-Nachricht", grants: "Berechtigung", tasks: "Aufgabe", memory: "Gedächtnis", "metric-entry": "Kennzahl-Wert", "metric-goal": "Kennzahl-Ziel", meetup: "Nächstes Meetup", posts: "Instagram-Beitrag", brand: "Markenprofil", settings: "Instagram-Rhythmus" };
const cut = (s, n) => (!s ? "" : s.length > n ? s.slice(0, n) + "…" : s);
const whenDe = (t) => new Date(t).toLocaleString("de-DE", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
const ACT_STATE_DE = { offen: "wartet auf Bestätigung", vorschlag: "Vorschlag", laeuft: "läuft", erledigt: "erledigt", abgelehnt: "abgelehnt", verworfen: "verworfen", doppelt: "Dublette, nicht angelegt", fehler: "Fehler", rueckgaengig: "rückgängig gemacht" };
/* Konkrete Unterschiede zweier Versionen (verständlich, ohne Technikfelder) */
const FIELD_DE = { title: "Titel", text: "Text", done: "erledigt", due: "Frist", prio: "Priorität", status: "Status", deleted: "gelöscht", value: "Wert", date: "Datum", goal: "Ziel", place: "Ort", auto: "Name automatisch", cat: "Bereich", area: "Bereich", note: "Notiz" };
function diffText(coll, a, b) {
  if (!a || !b) return "";
  const out = [];
  const show = (v) => (v === true ? "ja" : v === false || v == null || v === "" ? "nein/leer" : "„" + cut(String(v), 60) + "“");
  for (const k of Object.keys(FIELD_DE)) if (k in a || k in b) if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null) && !(!a[k] && !b[k])) out.push(`${FIELD_DE[k]}: ${show(a[k])} ↔ ${show(b[k])}`);
  if (coll === "chatMsgs") {
    const B = b.actions || [];
    for (const x of a.actions || []) {
      const y = B.find((z) => z.id === x.id);
      if (!y) out.push(`Auftrag „${cut(x.title, 50)}“ nur in „Gilt jetzt“`);
      else if (x.status !== y.status) out.push(`Auftrag „${cut(x.title, 50)}“: ${ACT_STATE_DE[x.status] || x.status} ↔ ${ACT_STATE_DE[y.status] || y.status}`);
    }
    for (const y of B) if (!(a.actions || []).some((x) => x.id === y.id)) out.push(`Auftrag „${cut(y.title, 50)}“ nur in „Andere Version“`);
  }
  return out.length ? out.map(esc).join("<br>") : "keine inhaltlichen Unterschiede (nur technische Angaben)";
}
function recLine(coll, r, mid) {
  if (!r) return "–";
  if (coll === "tasks")
    return `${esc(r.title)} <span class="mut">· ${esc(r.prio)}${r.due ? " · Frist " + fmt(r.due) : ""}${r.done ? " · erledigt" : ""}</span>`;
  if (coll === "posts") return `${esc(r.title)} <span class="mut">· ${esc(PSTATUS[r.status] || r.status)}${r.date ? " · " + fmt(r.date) : ""}${r.deleted ? " · gelöscht" : ""}</span>`;
  if (coll === "brand") return `Region ${esc(r.region || "–")} · Anmeldung ${esc(r.signup || "–")}`;
  if (coll === "settings") return `${esc((r.days || []).map((d) => WD[d]).join("/"))} · ${esc(r.time)} Uhr`;
  if (coll === "memory") return `${esc(r.title)}${r.text ? `<div class="mut">${esc(cut(r.text, 140))}</div>` : ""}`;
  if (coll === "metric-entry") {
    const m = S.metrics.find((x) => x.id === mid);
    return `${m ? esc(m.name) + ": " : ""}${num(r.value)} <span class="mut">· ${r.date ? fmt(r.date) : "ohne Datum"}${r.deleted ? " · entfernt" : ""}</span>`;
  }
  if (coll === "metric-goal") return "Ziel " + (r.goal === "" || r.goal == null ? "(leer)" : esc(r.goal));
  if (coll === "chats") {
    const n = (S.chatMsgs || []).filter((m) => m.chat === r.id && !m.deleted).length;
    return `„${esc(r.title || "Chat")}“ <span class="mut">· ${r.auto ? "Name automatisch" : "Name von dir"} · ${pl(n, "Nachricht", "Nachrichten")}${r.deleted ? " · gelöscht" : ""}</span>`;
  }
  if (coll === "chatMsgs") {
    const c = (S.chats || []).find((x) => x.id === r.chat);
    const acts = (r.actions || []).map((x) => `${esc(cut(x.title, 60))}: <b>${esc(ACT_STATE_DE[x.status] || x.status)}</b>`).join("; ");
    return `Chat „${esc(c ? c.title : "unbekannt")}“ · ${r.role === "user" ? "deine Nachricht" : "Antwort der KI"}${r.at ? " vom " + whenDe(r.at) : ""}<div class="mut">„${esc(cut(r.text || "", 140))}“</div>${acts ? `<div class="mut">Aufträge: ${acts}</div>` : ""}${r.deleted ? '<div class="mut">gelöscht</div>' : ""}`;
  }
  if (coll === "meetup") return `${esc(r.place || "Ort fehlt")} <span class="mut">· ${r.date ? fmt(r.date) : "Datum fehlt"}${r.goal !== "" && r.goal != null ? " · Ziel " + esc(r.goal) : ""}</span>`;
  return "";
}
/* ab 2.45: der aktuelle Eintrag gehört in die Entscheidung, wenn er seit der Erkennung erneut geändert wurde */
function cfNeuesterHtml(c) {
  const cur = typeof cfAktuell === "function" ? cfAktuell(c) : null;
  const ku = (c.kept && c.kept.updatedAt) || 0;
  if (!cur || !cur.updatedAt || cur.updatedAt <= ku) return "";
  return `<div class="cf-neu"><span class="mut">Neuester Stand (geändert ${whenDe(cur.updatedAt)} – nach der Erkennung):</span> ${recLine(c.coll, cur, c.mid) || ""}<div class="mut">„So lassen“ behält diesen neuesten Stand. Eine ältere Version überschreibt nie einen neueren Wert.</div></div>`;
}
function conflictHtml(c) {
  const when = new Date(c.at).toLocaleDateString("de-DE");
  if (c.kind === "fork") {
    const p = S.memory.find((m) => m.id === c.ref);
    return `<div class="card rec bad" data-conflict="${esc(c.id)}"><b>Gedächtnis: zwei Änderungen am selben Eintrag</b><div class="mut">Ursprünglich: ${esc(p ? p.title : "unbekannt")} · erkannt ${when}</div>${c.options
      .map((oid) => {
        const m = S.memory.find((x) => x.id === oid);
        return m
          ? `<div class="card"><b>${esc(m.title)}</b><div class="mut">${fmt(m.date)}${m.changeReason ? " · Grund: " + esc(cut(m.changeReason, 120)) : ""}</div>${m.text ? `<div>${esc(cut(m.text, 200))}</div>` : ""}<button class="s p" data-a="cfx" data-id="${esc(c.id)}" data-v="${esc(oid)}" style="margin-top:6px">Diese Version gilt</button></div>`
          : "";
      })
      .join("")}<button class="s" data-a="cfx" data-id="${esc(c.id)}" data-v="both">Beide als getrennte Einträge behalten</button></div>`;
  }
  return `<div class="card rec warn" data-conflict="${esc(c.id)}"><b>${COLL[c.coll] || esc(c.coll)}: unterschiedlich geändert</b><div class="mut">erkannt ${when}</div><div><span class="mut">Gilt jetzt${c.kept && c.kept.updatedAt ? " (geändert " + whenDe(c.kept.updatedAt) + ")" : ""}:</span> ${recLine(c.coll, c.kept, c.mid) || '<span class="mut">(keine Anzeige möglich)</span>'}</div><div><span class="mut">Andere Version${c.other && c.other.updatedAt ? " (geändert " + whenDe(c.other.updatedAt) + ")" : ""}:</span> ${recLine(c.coll, c.other, c.mid) || '<span class="mut">(keine Anzeige möglich)</span>'}</div><div class="cf-diff"><span class="mut">Unterschiede:</span><br>${diffText(c.coll, c.kept, c.other)}</div>${cfNeuesterHtml(c)}<div class="row" style="margin-top:6px"><button class="s" data-a="cfx" data-id="${esc(c.id)}" data-v="keep">So lassen</button><button class="s p" data-a="cfx" data-id="${esc(c.id)}" data-v="other">Andere Version übernehmen</button></div></div>`;
}

/* ---------- Backup prüfen / Import-Vorschau ---------- */
const SUM = { ok: "✅ Prüfsumme korrekt", bad: "❌ Prüfsumme falsch: Backup verändert oder beschädigt", missing: "❓ Prüfsumme fehlt", unavailable: "❓ Prüfsumme hier nicht prüfbar", legacy: "ℹ️ Älteres Backup-Format ohne Prüfsumme (Version 1 oder 2)" };
function inspectHtml(r) {
  if (!r.ok) return `<div class="card rec bad">${esc(r.error)}</div>`;
  if (r.kind === "values")
    return `<div class="card rec">Kennzahlen-Import mit ${pl(r.count, "Wert", "Werten")}.${r.preview ? `<div>Beim Zusammenführen: <b>${r.preview.added}</b> übernommen${r.preview.skipped ? `, <b>${r.preview.skipped}</b> ungültig (werden übersprungen)` : ""}</div>` : ""}</div>`;
  const p = r.preview,
    c = r.counts;
  return `<div class="card rec ${r.sum === "bad" ? "bad" : p.conflicts || p.skipped || !r.allHere ? "warn" : "ok"}"><b>${r.env ? "Backup vom " + new Date(r.createdAt).toLocaleString("de-DE") : "Backup im älteren Format (Datenversion " + esc(r.schema) + ")"}</b>
<div>${SUM[r.sum] || ""}</div><div class="mut">Enthält: ${c.memory} Gedächtnis-Einträge, ${c.tasks} Aufgaben, ${c.posts} Instagram-Beiträge, ${c.values} Kennzahl-Werte, ${c.aitest} KI-Testergebnisse</div>
<div>Beim Zusammenführen: <b>${p.added}</b> neu, <b>${p.updated}</b> aktualisiert, <b>${p.conflicts}</b> ${p.conflicts === 1 ? "Konflikt" : "Konflikte"}${p.skipped ? `, <b>${p.skipped}</b> ungültig (werden übersprungen)` : ""}</div>
<div class="mut">${r.allHere ? "Alle Einträge dieses Backups sind auf diesem Gerät vorhanden." : "Dieses Backup enthält Einträge, die auf diesem Gerät fehlen."}</div></div>`;
}
function importSheet(r) {
  const p = r.preview;
  sheet(
    `<h1>Backup zusammenführen</h1>${inspectHtml(r)}${r.kind === "state" ? `<p>Vor dem Zusammenführen wird automatisch ein Rückgängig-Punkt angelegt. Vorhandene Einträge werden nicht gelöscht.${p.conflicts ? " Konflikte kannst du danach unter „Mehr › Datenkonflikte“ entscheiden." : ""}</p>` : "<p>Die Werte werden als geprüfte Kennzahlen übernommen. Vorher wird ein Rückgängig-Punkt angelegt.</p>"}<div class="row"><button class="p" data-a="impGo">Jetzt zusammenführen</button><button data-a="close">Abbrechen</button></div>`,
  );
}
async function makeUndoPoint(label) {
  const pt = { at: Date.now(), label, data: clone(S), aitest: (await aiLoad()) || [] };
  const ok = await kvPut("pre-import", pt);
  const chk = ok && (await kvGet("pre-import"));
  if (!chk || JSON.stringify(chk.data) !== JSON.stringify(pt.data)) {
    logEvent("error", "undo.snapshot", "Rückgängig-Punkt konnte nicht gespeichert werden");
    return false;
  }
  PREIMP = pt;
  return true;
}
async function applyImport(text) {
  const p = parseBackup(text);
  if (!p.ok) return { ok: false, error: p.error };
  if (!(await makeUndoPoint("Import"))) return { ok: false, error: "Rückgängig-Punkt nicht möglich. Es wurde nichts verändert." };
  if (p.kind === "values") {
    let n = 0;
    for (const x of p.values) if (x && ingest(x.key, x.date, x.value, x.source)) n++;
    await save();
    logEvent("info", "import.values", n + " von " + p.values.length + " Werten übernommen");
    return { ok: true, n, conflicts: 0, skipped: p.values.length - n };
  }
  if (p.env && p.env.sha256) {
    const h = await sha256(payloadOf(p.env.data, p.env.aitest || []));
    if (h != null && h !== p.env.sha256) return { ok: false, error: "Backup verändert oder beschädigt. Es wurde nichts übernommen." };
  }
  const inc = cleanIncoming(p.data, p.aitest);
  const rep = mergeInto(S, inc);
  if (inc.aitest.length) {
    const l = (await aiLoad()) || [];
    for (const x of inc.aitest) if (!l.some((y) => y.id === x.id)) l.push(x);
    await aiSave(l);
  }
  await save();
  logEvent("info", "import.state", `neu ${rep.added}, aktualisiert ${rep.updated}, Konflikte ${rep.conflicts}, übersprungen ${rep.skipped}`);
  return { ok: true, n: rep.added + rep.updated, conflicts: rep.conflicts, skipped: rep.skipped };
}

/* ---------- Diagnose ---------- */
/* Selbsttest: Verschlüsselungs-Kodierung großer Datenmengen auf genau diesem Gerät (Browser-Grenzen wie bei iOS/WebKit) */
function syncSelfTest() {
  if (typeof b64 !== "function") return "nicht verfügbar";
  try {
    const u = new Uint8Array(300000);
    for (let i = 0; i < u.length; i++) u[i] = (i * 31 + 7) & 255;
    const back = unb64(b64(u));
    const st = typeof SYNC_STATE !== "undefined" && SYNC_STATE ? SYNC_STATE : {};
    const size = (SYNC && SYNC.size) || st.size || 0;
    if (back.length === u.length && back.every((x, i) => x === u[i]))
      return "OK (300 KB kodiert und zurückgelesen)" + (size ? " · zuletzt übertragen " + Math.round(size / 1024) + " KB von höchstens " + Math.round(SYNC_LIMIT / 1024) + " KB (" + Math.round((size / SYNC_LIMIT) * 100) + " %)" + (st.zip || SYNC.zip ? ", komprimiert" : "") : "") + (canGzip() ? "" : " · Komprimierung auf diesem Gerät nicht verfügbar");
    logEvent("error", "sync.selbsttest", "Kodierung großer Daten fehlerhaft");
    return "FEHLER (Kodierung fehlerhaft)";
  } catch (e) {
    logEvent("error", "sync.selbsttest", e.name + ": " + e.message);
    return "FEHLER (" + e.name + ": " + e.message + ")";
  }
}
async function runChecks() {
  const c = {};
  c.app = APP_VERSION;
  c.schema = SCHEMA + " (gespeichert: " + S.v + ")";
  c.mode =
    (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone ? "Home-Bildschirm-App" : "Browser-Tab";
  c.online = navigator.onLine ? "online" : "offline";
  c.sw = "serviceWorker" in navigator ? (navigator.serviceWorker.controller ? "aktiv" : "registriert, noch nicht aktiv") : "nicht unterstützt";
  try {
    c.caches = "caches" in window ? (await caches.keys()).filter((k) => k.startsWith("vivalink")).join(", ") || "keine" : "nicht unterstützt";
  } catch (e) {
    c.caches = "Fehler";
  }
  const probe = { t: Date.now(), r: Math.random() };
  const w = await kvPut("probe", probe),
    r = await kvGet("probe");
  c.storage = w && r && r.t === probe.t && r.r === probe.r ? "OK (Schreiben und Lesen)" : "FEHLER";
  if (c.storage === "FEHLER") logEvent("error", "storage.probe", "Schreib-/Lesetest fehlgeschlagen");
  try {
    c.persist = navigator.storage && navigator.storage.persisted ? ((await navigator.storage.persisted()) ? "ja" : "nein (iOS kann Daten bei Speichermangel löschen)") : "unbekannt";
  } catch (e) {
    c.persist = "unbekannt";
  }
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      c.quota = (e.usage / 1048576).toFixed(1) + " MB von " + Math.round(e.quota / 1048576) + " MB";
    } else c.quota = "unbekannt";
  } catch (e) {
    c.quota = "unbekannt";
  }
  c.gpu = await gpuInfo();
  const ai = (await aiLoad()) || [];
  c.counts = `Gedächtnis ${S.memory.filter((m) => m.active).length}/${S.memory.length}, Aufgaben offen ${S.tasks.filter((t) => !t.done).length}/${S.tasks.length}, Kennzahl-Werte ${S.metrics.reduce((n, m) => n + m.entries.filter((e) => !e.deleted).length, 0)}, KI-Tests ${ai.length}`;
  c.backup = S.lastBackup ? fmt(S.lastBackup) + " (vor " + ago(S.lastBackup) + " Tagen)" : "noch keines";
  c.safety = (SAFE ? "Sicherheitskopie vorhanden" : "keine Sicherheitskopie") + " · " + (PREIMP ? "Rückgängig-Punkt vorhanden" : "kein Rückgängig-Punkt") + " · " + ((await kvGet("snaps")) || []).length + " automatische Sicherungspunkte";
  c.conflicts = openConflicts().length + " offen, " + S.conflicts.filter((x) => x.resolved).length + " entschieden";
  c.synccodec = syncSelfTest();
  c.integrity = integrity();
  return c;
}
const DL = { app: "App-Version", schema: "Datenversion", mode: "Anzeige", online: "Netz", sw: "Service Worker", caches: "Offline-Speicher", storage: "Speichertest", persist: "Vor Löschung geschützt", quota: "Speicherbelegung", gpu: "WebGPU", counts: "Datenumfang", backup: "Letztes Backup", safety: "Sicherungen", conflicts: "Datenkonflikte", synccodec: "Synchronisierung (Selbsttest)" };
/* ---------- ab 2.39: Darstellung prüfen (Ursachenanalyse „Titel unscharf“) ----------
   Misst auf dem echten Gerät statt zu raten: Geräteskalierung, Anzeigezoom von iOS, Seitenzoom, Home-Bildschirm-Modus,
   sicherer Bereich, genaue Lage des Titels (Bruchteile von Bildpunkten) und Eigenschaften aller umgebenden Elemente,
   die eine eigene Grafikebene erzwingen (Transformation, Filter, Transparenz, feste Position). Keine Inhalte. */
const DS_NATIV = [640, 750, 828, 1080, 1125, 1170, 1179, 1206, 1242, 1284, 1290, 1320, 1536, 1620, 1640, 1668, 1488, 2048, 2064];
/* ab 2.40: Ursache der Meldung „Titel nicht gefunden“ (Praxistest 2.39): Die Diagnose wird unter „Mehr“ geöffnet – dort ist
   die Startseite gar nicht dargestellt, der Titel fehlt also im Dokument. Jetzt wird die Startseite für die Messung kurz
   unter dem Fenster dargestellt (gleiche Lage wie beim normalen Öffnen: oben, nicht gescrollt) und danach die vorherige
   Ansicht wiederhergestellt. Ohne gefundenen Titel gibt es KEINE Aussage „keine Ursache“, sondern „Messung nicht möglich“. */
function dsTitel(doc) {
  return doc.querySelector("#app .hdr h1");
}
function darstellung(doc = document, win = window, opt = {}) {
  let h = dsTitel(doc),
    vorher = null,
    sy = win.scrollY || 0;
  if (!h && opt.startseite !== false && typeof render === "function" && typeof tab !== "undefined") {
    vorher = tab;
    try {
      tab = "home";
      render();
      win.scrollTo(0, 0);
      h = dsTitel(doc);
    } catch {
      h = null;
    }
  }
  try {
    return darstellungMessen(doc, win, h, vorher ? "Startseite (für die Messung kurz dargestellt, nicht gescrollt)" : "Startseite" + (sy ? " (gescrollt um " + sy + " Punkte)" : ""));
  } finally {
    if (vorher && vorher !== "home") {
      tab = vorher;
      render();
      win.scrollTo(0, sy);
    }
  }
}
function darstellungMessen(doc, win, h, ort) {
  const dpr = win.devicePixelRatio || 1,
    sw = win.screen ? win.screen.width : 0,
    sh = win.screen ? win.screen.height : 0;
  const vv = win.visualViewport;
  const standalone = !!(win.navigator.standalone || (win.matchMedia && win.matchMedia("(display-mode: standalone)").matches));
  const probe = doc.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;padding-top:env(safe-area-inset-top,0px)";
  doc.body.appendChild(probe);
  const safe = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  probe.remove();
  const r = h ? h.getBoundingClientRect() : null;
  const bruch = (v) => Math.abs(v * dpr - Math.round(v * dpr)) > 0.01;
  const ebenen = [],
    stil = [];
  for (let e = h; e && e !== doc.documentElement; e = e.parentElement) {
    const c = getComputedStyle(e);
    const z = [c.transform !== "none" && "Transformation", c.filter !== "none" && "Filter", c.backdropFilter && c.backdropFilter !== "none" && "Hintergrundfilter", c.webkitBackdropFilter && c.webkitBackdropFilter !== "none" && "Hintergrundfilter", c.willChange !== "auto" && "will-change", Number(c.opacity) < 1 && "Transparenz", /fixed|sticky/.test(c.position) && "feste Position", c.mixBlendMode && c.mixBlendMode !== "normal" && "Mischmodus", c.clipPath && c.clipPath !== "none" && "Beschnitt", c.mask && c.mask !== "none" && c.mask !== "" && "Maske", c.webkitBackgroundClip === "text" && "Text-Hintergrund", c.contain && /paint|strict|content/.test(c.contain) && "contain"].filter(Boolean);
    if (z.length) ebenen.push((e.tagName || "").toLowerCase() + (e.id ? "#" + e.id : e.className ? "." + String(e.className).split(" ")[0] : "") + ": " + [...new Set(z)].join(", "));
  }
  // Überlagerungen: Was liegt tatsächlich über der Titelmitte? (z. B. halbtransparente Leisten)
  let ueber = "";
  if (r && r.width && doc.elementFromPoint) {
    const top = doc.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (top && top !== h && !h.contains(top)) ueber = (top.tagName || "").toLowerCase() + (top.id ? "#" + top.id : top.className ? "." + String(top.className).split(" ")[0] : "");
  }
  const cs = h ? getComputedStyle(h) : null;
  if (cs) {
    if (cs.webkitFontSmoothing && cs.webkitFontSmoothing !== "auto") stil.push("Schriftglättung " + cs.webkitFontSmoothing);
    if (cs.textRendering && cs.textRendering !== "auto") stil.push("text-rendering " + cs.textRendering);
    if (cs.textShadow && cs.textShadow !== "none") stil.push("Textschatten");
    if (cs.webkitTextStrokeWidth && parseFloat(cs.webkitTextStrokeWidth) > 0) stil.push("Textkontur");
    if (cs.fontSynthesis && cs.fontSynthesis !== "none" && !/^(weight style|style weight)/.test(cs.fontSynthesis)) stil.push("font-synthesis " + cs.fontSynthesis);
  }
  const zoomIos = dpr > 1 && sw > 0 && !DS_NATIV.includes(Math.round(sw * dpr)) && !DS_NATIV.includes(Math.round(sh * dpr));
  const D = {
    gemessen: !!(h && r && r.width > 0),
    ort,
    geraet: sw + "×" + sh + " Punkte, Skalierung " + dpr + (zoomIos ? " (nicht nativ)" : ""),
    fenster: win.innerWidth + "×" + win.innerHeight,
    seitenzoom: vv ? Math.round(vv.scale * 1000) / 1000 : 1,
    modus: standalone ? "Home-Bildschirm-App" : "Browser",
    sicher: safe,
    randstreifen: (() => {
      const k = doc.getElementById ? doc.getElementById("kopfrand") : null;
      return k ? Math.round(k.getBoundingClientRect().height) + " Punkte (fest, deckend)" : "fehlt";
    })(),
    titel: r && r.width ? "x " + r.left.toFixed(2) + ", y " + r.top.toFixed(2) + ", " + r.width.toFixed(2) + "×" + r.height.toFixed(2) : "nicht gefunden",
    schrift: cs ? cs.fontWeight + " " + cs.fontSize + " / " + cs.lineHeight + " · " + cs.fontFamily.split(",")[0] : "",
    stil,
    ueber,
    ebenen,
  };
  const U = [];
  if (!D.gemessen) U.push({ k: "bad", t: "Messung nicht möglich: Der Titel der Startseite wurde nicht gefunden. Daher keine Aussage über die Ursache. Bitte „Vergleich auf der Startseite“ verwenden." });
  if (zoomIos) U.push({ k: "bad", t: "Anzeigezoom von iOS aktiv („Vergrößert“): Das Bild wird nicht in ganzen Bildpunkten dargestellt – alles wirkt leicht weich, besonders fette Schrift. Abhilfe nur in iOS: Einstellungen › Anzeige & Helligkeit › Anzeigezoom › „Standard“ (oder „Mehr Platz“)." });
  if (vv && Math.abs(vv.scale - 1) > 0.001) U.push({ k: "bad", t: "Die Seite ist gezoomt (Faktor " + D.seitenzoom + "). Mit zwei Fingern zurück auf 100 % zoomen." });
  if (r && r.width && (bruch(r.left) || bruch(r.top))) U.push({ k: "warn", t: "Titel liegt zwischen zwei Bildpunkten (y " + r.top.toFixed(2) + " bei Skalierung " + dpr + ") – kann Schrift weicher wirken lassen." });
  if (bruch(safe)) U.push({ k: "warn", t: "Sicherer Bereich oben ist kein ganzer Bildpunkt (" + safe + ")." });
  if (ebenen.length) U.push({ k: "warn", t: "Titel liegt in einer eigenen Grafikebene: " + ebenen.join("; ") + "." });
  if (ueber) U.push({ k: "warn", t: "Über dem Titel liegt ein anderes Element (" + ueber + ") – eine Überlagerung kann Text weicher wirken lassen." });
  if (D.gemessen && !U.length)
    U.push({ k: "ok", t: "Für diesen Zeitpunkt keine technische Ursache messbar: Titel gefunden, ganzzahlige Lage, kein Zoom, keine Grafikebene, keine Überlagerung. Das schließt Effekte beim Scrollen oder nach dem Zurückkehren in die App nicht aus – dafür den Vergleich auf der Startseite verwenden." });
  D.ursachen = U;
  return D;
}
const darstellungText = (D) => ["Darstellung:", "- Gemessen: " + (D.gemessen ? "ja, " + D.ort : "nein – keine Aussage zur Ursache"), "- Gerät: " + D.geraet, "- Fenster: " + D.fenster, "- Seitenzoom: " + D.seitenzoom, "- Modus: " + D.modus, "- Sicherer Bereich oben: " + D.sicher, "- Randstreifen oben: " + D.randstreifen, "- Titel: " + D.titel, "- Schrift: " + D.schrift, "- Grafikebenen: " + (D.ebenen.join("; ") || "keine"), "- Stil: " + ((D.stil || []).join(", ") || "Standard"), "- Überlagerung: " + (D.ueber || "keine"), ...D.ursachen.map((u) => "- Befund: " + u.t)];
function darstellungHtml(D) {
  return `<h2>Darstellung prüfen</h2><div class="card" id="darstellung">${D.ursachen.map((u) => `<div class="rec ${u.k}" style="margin:4px 0">${esc(u.t)}</div>`).join("")}<div class="mut" style="margin-top:6px">Gerät ${esc(D.geraet)} · ${esc(D.modus)} · Seitenzoom ${esc(D.seitenzoom)} · Titel ${esc(D.titel)}</div>
<div class="mut" style="margin-top:6px">Die Vergleichszeilen hier liegen in diesem Fenster (eigene Ebene) – sie können schärfer wirken als der Titel, ohne etwas zu beweisen. Aussagekräftig ist nur der Vergleich direkt auf der Startseite unter dem echten Titel.</div><button class="p" data-a="dsVergleich" style="margin-top:8px">Vergleich auf der Startseite</button></div>`;
}
/* Vergleich im selben Zusammenhang wie der echte Titel: Zeilen direkt unter dem Titel in der Startseite (gleiche Ebene,
   gleicher Fluss), nur bis zum nächsten Neuaufbau sichtbar. Ändert keine Einstellungen. */
const DS_VARIANTEN = [
  ["A – wie der Titel", ""],
  ["B – Schriftstärke 700", "font-weight:700"],
  ["C – eigene Grafikebene", "transform:translateZ(0)"],
  ["D – Schriftglättung Standard", "-webkit-font-smoothing:auto"],
  ["E – Schriftstärke 600", "font-weight:600"],
];
function dsVergleich(doc = document) {
  const h = dsTitel(doc);
  if (!h) return false;
  const box = doc.createElement("div");
  box.id = "dsVergleich";
  box.className = "card";
  box.innerHTML =
    '<div class="mut" style="font-size:12px">Vergleich unter dem echten Titel (gleiche Ebene). Welche Zeile wirkt so unscharf wie der Titel oben, welche schärfer? Auch einmal kurz scrollen und erneut ansehen.</div>' +
    DS_VARIANTEN.map(([n, st]) => `<div style="margin:6px 0"><div class="mut" style="font-size:12px">${n}</div><div class="dsv" style="font-size:17px;font-weight:800;line-height:22px;${st}">Vivalink Management AI</div></div>`).join("") +
    // ab 2.44: „Vivalink Management AI“, „Aufgaben“ und „Neu“ wirken unscharf – gemeinsam ist nur die Lage direkt unter der
    // Statusleiste. Probe G verschiebt den ganzen Inhalt vorübergehend 48 Punkte tiefer (nicht gespeichert): Wirkt der Titel
    // dann scharf, liegt die Ursache am oberen Bildschirmrand (iOS), nicht an Schrift oder Ebenen.
    `<div class="mut" style="font-size:12px;margin-top:6px">G – Abstand zum oberen Rand: Titel liegt ${Math.round(h.getBoundingClientRect().top)} Punkte unter der Oberkante.</div><button class="s" data-a="dsTiefer">${doc.documentElement.classList.contains("ds-tiefer") ? "Probe G beenden" : "Probe G: Inhalt 48 Punkte tiefer"}</button> ` +
    '<button data-a="dsEnde">Vergleich beenden</button>';
  h.closest(".hdr").after(box);
  return true;
}
function diagText(c) {
  const lines = ["Vivalink Management AI – Diagnosebericht (ohne Inhalte)", "Erstellt: " + new Date().toISOString(), ""];
  for (const k in DL) lines.push(DL[k] + ": " + c[k]);
  lines.push("", "Integritätsprüfung:", ...(c.integrity.length ? c.integrity.map((i) => "- [" + i.code + "] " + i.msg) : ["- keine Auffälligkeiten"]));
  if (c.darstellung) lines.push("", ...darstellungText(c.darstellung));
  lines.push("", "Technisches Protokoll (neueste zuerst):");
  const L = LOG.slice(-50).reverse();
  lines.push(...(L.length ? L.map((e) => `- ${new Date(e.at).toISOString()} ${e.level} ${e.code}${e.n ? " ×" + e.n : ""}: ${e.msg}`) : ["- leer"]));
  return lines.join("\n");
}
async function diagSheet() {
  const c = await runChecks();
  try {
    c.darstellung = darstellung();
  } catch {
    c.darstellung = null;
  }
  const L = LOG.slice(-30).reverse();
  sheet(
    `<h1>Diagnose</h1><div class="card" id="diagChecks">${Object.keys(DL)
      .map((k) => `<div style="margin:3px 0 7px"><div class="mut">${DL[k]}</div><b data-check="${k}">${esc(c[k])}</b></div>`)
      .join("")}</div>
<h2>Integritätsprüfung</h2>${c.integrity.length ? c.integrity.map((i) => `<div class="card rec ${i.sev >= 2 ? "bad" : "warn"}" data-issue="${esc(i.code)}">${esc(i.msg)}</div>`).join("") : '<div class="card rec ok" data-issue="none">Keine Auffälligkeiten.</div>'}
${c.darstellung ? darstellungHtml(c.darstellung) : ""}
${actionsHtml()}
${typeof ciHtml === "function" ? ciHtml() : ""}
<h2>Technisches Protokoll</h2>${L.length ? L.map((e) => `<div class="card ${e.level === "error" ? "rec bad" : e.level === "warn" ? "rec warn" : ""}" data-log="${esc(e.code)}"><div class="row sp"><b>${esc(e.code)}${e.n ? " ×" + e.n : ""}</b><span class="mut">${new Date(e.at).toLocaleString("de-DE")}</span></div><div class="mut">${esc(e.msg)}</div></div>`).join("") : '<p class="mut">Keine Einträge.</p>'}
<p class="mut">Der Diagnosebericht enthält Versionen, Prüfergebnisse, Zähler und technische Meldungen, aber keine Inhalte. Du kannst ihn in einen Reparaturauftrag für Claude Code einfügen.</p>
<textarea id="diagTxt" readonly style="min-height:120px">${esc(diagText(c))}</textarea>
<div class="row"><button class="p" data-a="cpDiag">Diagnosebericht kopieren</button><button data-a="clrLog">Protokoll leeren</button><button data-a="close">Schließen</button></div>`,
  );
}

/* ---------- Automatische lokale Sicherungspunkte (täglich, die letzten 7 Tage) ---------- */
const SNAP_KEEP = 7;
let LASTSNAP = null; // Datum des letzten automatischen Sicherungspunkts
async function autoSnapshot(force = false) {
  const idx = (await kvGet("snaps")) || [];
  const d = today();
  if (!force && idx.includes(d)) {
    // Sicherungspunkt des Tages beim Start auffrischen, wenn er älter als 3 Stunden ist (Änderungen des Tages sichern)
    const cur = await kvGet("snap-" + d);
    if (cur && Date.now() - (cur.at || 0) < 3 * 3600e3) return false;
  }
  const ok = await kvPut("snap-" + d, { at: Date.now(), app: APP_VERSION, data: clone(S), aitest: (await aiLoad()) || [] });
  if (!ok) {
    logEvent("error", "snapshot", "Sicherungspunkt nicht gespeichert");
    return false;
  }
  const list = [...new Set([d, ...idx])].sort().reverse();
  for (const old of list.slice(SNAP_KEEP)) await kvPut("snap-" + old, null);
  await kvPut("snaps", list.slice(0, SNAP_KEEP));
  LASTSNAP = d;
  logAction("snapshot.auto", "auto", true, d);
  return true;
}
async function snapList() {
  const idx = (await kvGet("snaps")) || [];
  const out = [];
  for (const d of idx) {
    const s = await kvGet("snap-" + d);
    if (s) out.push({ d, at: s.at, n: (s.data.memory || []).length + (s.data.tasks || []).length + ((s.data.studio && s.data.studio.posts) || []).length });
  }
  return out;
}
async function snapSheet() {
  const L = await snapList();
  sheet(`<h1>Automatische Sicherungspunkte</h1><p class="mut">Die App sichert deine Daten automatisch einmal täglich auf diesem Gerät (die letzten ${SNAP_KEEP} Tage). Das schützt vor Bedien- und Importfehlern, nicht vor dem Verlust des Geräts – dafür folgt die Synchronisierung.</p>${L.length ? L.map((s) => `<div class="card row sp"><div><b>${fmt(s.d)}</b><div class="mut">${new Date(s.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr · ${s.n} Einträge</div></div><button class="s" data-a="snapRestore" data-id="${esc(s.d)}">Wiederherstellen</button></div>`).join("") : '<p class="mut">Noch kein Sicherungspunkt.</p>'}<button data-a="close">Schließen</button>`);
}
async function snapRestore(d) {
  if (window._sr !== d) {
    window._sr = d;
    return toast("Nochmal tippen, um den Stand vom " + fmt(d) + " wiederherzustellen");
  }
  window._sr = null;
  const s = await kvGet("snap-" + d);
  if (!s) return toast("Sicherungspunkt nicht gefunden");
  if (!(await makeUndoPoint("Vor Wiederherstellung " + fmt(d)))) return toast("Rückgängig-Punkt nicht möglich. Nichts verändert.");
  S = clone(s.data);
  migrate();
  await aiSave(s.aitest || []);
  await save();
  logEvent("info", "snapshot.restore", "Sicherungspunkt wiederhergestellt");
  close();
  render();
  toast("Stand vom " + fmt(d) + " wiederhergestellt (rückgängig unter „Mehr“)");
}

/* Selbstprüfung nach Updates (ab 2.26, Selbstreparatur Nr. 4, docs/SELBSTREPARATUR.md): Startdauer, Zustand des
   Service Workers und veraltete eigene Offline-Speicher. Repariert wird nur das Eindeutige und Risikoarme: veraltete
   eigene Speicher älterer Versionen werden entfernt (der Service Worker tut das normalerweise selbst; hängt oder fehlt
   er, bliebe sonst Platz belegt). Ohne Speicher der aktuellen Version (Update läuft gerade) bleibt der neueste ältere als
   Offline-Rückfall erhalten. Speicher der Testversion bzw. der echten App, fremde und neuere Speicher bleiben unberührt.
   Keine Daten betroffen; protokolliert; Rückweg: der Service Worker legt den Speicher beim nächsten Laden neu an. */
/* Begrenzte Selbstreparatur (ab 2.27, Vorgabe des Gründers): je Art höchstens REPAIR_MAX automatische Versuche in 24 h –
   keine Endlosschleifen. Ist die Grenze erreicht, wird nicht weiter repariert, sondern eine verständliche Störungsmeldung
   erzeugt („repair.fehlschlag“ → Störungsmeldung an Claude, Anzeige unter „Mehr › Autonomie“). Ein erfolgreicher Durchgang
   setzt die Zählung zurück. Gespeichert, damit die Grenze auch über App-Neustarts gilt. */
const REPAIR_MAX = 3,
  REPAIR_FENSTER = 864e5;
const REPAIR_TEXT = {
  "sync.haenger": "Die Synchronisierung blieb wiederholt hängen; die automatische Reparatur ist für 24 Stunden ausgesetzt. Deine Daten bleiben auf diesem Gerät. Bitte die App einmal vollständig schließen und neu öffnen.",
  cache: "Veraltete Offline-Speicher ließen sich wiederholt nicht entfernen. Die App funktioniert weiter; Claude prüft die Ursache.",
};
let REPAIR = { versuche: {}, ok: 0, gesperrt: {} };
async function repairLoad() {
  try {
    const r = await kvGet("repair-state");
    if (r && r.versuche) REPAIR = { versuche: r.versuche, ok: r.ok || 0, gesperrt: r.gesperrt || {} };
  } catch (e) {}
}
const repairSave = () => kvPut("repair-state", REPAIR).catch(() => {});
function reparaturErlaubt(art, now = Date.now()) {
  const L = (REPAIR.versuche[art] = (REPAIR.versuche[art] || []).filter((t) => now - t < REPAIR_FENSTER));
  if (L.length >= REPAIR_MAX) {
    if (!REPAIR.gesperrt[art] || now - REPAIR.gesperrt[art] >= REPAIR_FENSTER) {
      REPAIR.gesperrt[art] = now;
      logEvent("error", "repair.fehlschlag", REPAIR_TEXT[art] || "Automatische Reparatur „" + art + "“ mehrfach erfolglos");
      logAction("repair.technik", "auto", false, "Reparatur „" + art + "“ ausgesetzt: " + REPAIR_MAX + " Versuche in 24 h ohne Erfolg");
      repairSave();
    }
    return false;
  }
  L.push(now);
  repairSave();
  return true;
}
function reparaturErfolg(art, now = Date.now()) {
  if (!(REPAIR.versuche[art] || []).length && !REPAIR.gesperrt[art]) return;
  REPAIR.versuche[art] = [];
  delete REPAIR.gesperrt[art];
  REPAIR.ok = now;
  repairSave();
}
const verCmp = (a, b) => {
  const x = String(a).split(".").map(Number),
    y = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};
const START_LANGSAM_MS = 10000;
async function updateSelfCheck(startMs) {
  const out = { removed: [], kept: null, slow: false, sw: "-" };
  if (Number.isFinite(startMs) && startMs > START_LANGSAM_MS) {
    out.slow = true;
    logEvent("warn", "start.langsam", "Start dauerte " + Math.round(startMs / 1000) + " s");
  }
  try {
    const sw = navigator.serviceWorker;
    if (sw) {
      const reg = await Promise.race([sw.getRegistration(), new Promise((r) => setTimeout(() => r(null), 3000))]);
      out.sw = reg ? (reg.active ? reg.active.state : "kein aktiver") + (reg.waiting ? ", wartend" : "") + (reg.installing ? ", installiert gerade" : "") : "nicht registriert";
    }
    if (typeof caches === "undefined") return out;
    const CH = IS_TEST ? "vivalink-test-" : "vivalink-";
    const mine = (await caches.keys())
      .filter((k) => k.startsWith(CH) && (IS_TEST || !k.startsWith("vivalink-test-")))
      .map((k) => ({ k, v: k.slice(CH.length) }))
      .filter((x) => /^\d+\.\d+\.\d+$/.test(x.v));
    const older = mine.filter((x) => verCmp(x.v, APP_VERSION) < 0).sort((a, b) => verCmp(b.v, a.v));
    const drop = mine.some((x) => x.v === APP_VERSION) ? older : older.slice(1);
    if (drop.length < older.length) out.kept = older[0].k;
    if (drop.length && !reparaturErlaubt("cache")) return (out.ausgesetzt = true), out;
    for (const x of drop) if (await caches.delete(x.k)) out.removed.push(x.k);
    const rest = (await caches.keys()).filter((k) => drop.some((x) => x.k === k));
    if (drop.length && !rest.length) reparaturErfolg("cache");
    if (rest.length) logEvent("warn", "update.selbstpruefung", "Nicht entfernt: " + rest.join(", "));
    if (out.removed.length) {
      logEvent("info", "update.selbstpruefung", "Veraltete Offline-Speicher entfernt: " + out.removed.join(", "));
      logAction("repair.technik", "auto", true, "Veraltete Offline-Speicher entfernt: " + out.removed.join(", "));
    }
  } catch (e) {
    logEvent("warn", "update.selbstpruefung", (e && e.message) || "Selbstprüfung fehlgeschlagen");
  }
  return out;
}
