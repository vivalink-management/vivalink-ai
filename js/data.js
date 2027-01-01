/* Daten: Migration, Eingangsprüfung, Zusammenführen mit Konflikterkennung, Backup-Format, Integrität */

function migrate(T = S) {
  let ch = false;
  if (!Array.isArray(T.memory)) (T.memory = []), (ch = true);
  if (!Array.isArray(T.tasks)) (T.tasks = []), (ch = true);
  if (!T.dev) (T.dev = uid()), (ch = true);
  if (!T.metrics) (T.metrics = []), (ch = true);
  if (!T.suggest) (T.suggest = {}), (ch = true);
  if (!Array.isArray(T.conflicts)) (T.conflicts = []), (ch = true);
  for (const t of MT) {
    if (!T.metrics.some((m) => m.id === "m_" + t.k)) {
      // Keine Unternehmenswerte im Programmcode: Kennzahlen starten immer leer.
      T.metrics.push({ id: "m_" + t.k, key: t.k, name: t.n, unit: t.u, dir: t.d, goal: "", entries: [], updatedAt: Date.now() });
      ch = true;
    }
  }
  if (!T.meetup) (T.meetup = { date: "", place: "", goal: "", note: "", updatedAt: 0 }), (ch = true);
  if (!Array.isArray(T.grants)) (T.grants = []), (ch = true); // widerrufbare Berechtigungen (additiv, ältere Versionen ignorieren sie)
  // KI-Chat (ab Datenversion 5): Chats und Nachrichten als eigene Listen (additiv)
  if (!Array.isArray(T.chats)) (T.chats = []), (ch = true);
  if (!Array.isArray(T.chatMsgs)) (T.chatMsgs = []), (ch = true);
  // Finanzen (ab Datenversion 6): eigene Liste (additiv; ältere Versionen lassen sie unverändert)
  if (!Array.isArray(T.fin)) (T.fin = []), (ch = true);
  // Entscheidungen (ab Datenversion 7): eigene Liste (additiv; ältere Versionen lassen sie unverändert)
  if (!Array.isArray(T.dec)) (T.dec = []), (ch = true);
  // Finanz-Entwürfe aus Belegen (ab Datenversion 8): eigene Liste (additiv; ältere Versionen lassen sie unverändert)
  if (!Array.isArray(T.belege)) (T.belege = []), (ch = true);
  // Instagram-Studio (ab Datenversion 4): fehlende Felder ergänzen, Vorhandenes nie überschreiben
  const sd = studioDefaults();
  if (!T.studio || typeof T.studio !== "object") (T.studio = sd), (ch = true);
  for (const k of ["posts", "brand", "settings", "learned"]) if (T.studio[k] == null) (T.studio[k] = sd[k]), (ch = true);
  for (const o of ["brand", "settings"]) for (const k in sd[o]) if (T.studio[o][k] === undefined) (T.studio[o][k] = sd[o][k]), (ch = true);
  for (const k in sd.brand.colors) if (!T.studio.brand.colors[k]) (T.studio.brand.colors[k] = sd.brand.colors[k]), (ch = true);
  if (T.v !== SCHEMA) (T.v = SCHEMA), (ch = true);
  // vor 2.17 entstandene Scheinkonflikte bei KI-Chats verlustfrei auflösen (Konflikte sind gerätelokal)
  if (Array.isArray(T.conflicts) && Array.isArray(T.chats) && autoResolveChatConflicts(T)) ch = true;
  if (Array.isArray(T.conflicts) && cfUeberholtAufloesen(T)) ch = true;
  return ch;
}

/* ---------- Beschädigte Gerätedaten erkennen und reparieren ----------
   bad: unbrauchbar (z. B. kein Objekt, Listen fehlen/kein Array) → letzter intakter Sicherungspunkt
   junk: einzelne kaputte Einträge → werden entfernt (Original bleibt als Kopie erhalten) */
function checkState(raw) {
  if (raw == null) return { bad: false, junk: 0 };
  if (typeof raw !== "object" || Array.isArray(raw)) return { bad: true, junk: 0 };
  for (const k of ["memory", "tasks"]) if (raw[k] != null && !Array.isArray(raw[k])) return { bad: true, junk: 0 };
  if (raw.studio != null && (typeof raw.studio !== "object" || (raw.studio.posts != null && !Array.isArray(raw.studio.posts)))) return { bad: true, junk: 0 };
  if (raw.metrics != null && !Array.isArray(raw.metrics)) return { bad: true, junk: 0 };
  const bad = (x) => !x || typeof x !== "object" || typeof x.id !== "string";
  let junk = 0;
  if (raw.fin != null && !Array.isArray(raw.fin)) return { bad: true, junk: 0 };
  if (raw.dec != null && !Array.isArray(raw.dec)) return { bad: true, junk: 0 };
  if (raw.belege != null && !Array.isArray(raw.belege)) return { bad: true, junk: 0 };
  for (const L of [raw.memory, raw.tasks, raw.metrics, raw.grants, raw.fin, raw.dec, raw.belege, raw.studio && raw.studio.posts]) if (Array.isArray(L)) junk += L.filter(bad).length;
  for (const m of Array.isArray(raw.metrics) ? raw.metrics : []) if (m && m.entries != null && !Array.isArray(m.entries)) junk++;
  return { bad: false, junk };
}
function repairState(raw) {
  const ok = (x) => x && typeof x === "object" && typeof x.id === "string";
  for (const k of ["memory", "tasks", "metrics", "grants", "fin", "dec", "belege"]) if (Array.isArray(raw[k])) raw[k] = raw[k].filter(ok);
  if (raw.studio && Array.isArray(raw.studio.posts)) raw.studio.posts = raw.studio.posts.filter(ok);
  for (const m of raw.metrics || []) m.entries = Array.isArray(m.entries) ? m.entries.filter(ok) : [];
  return raw;
}

/* ---------- Eingangsprüfung für Backups (schützt vor beschädigten oder manipulierten Daten) ---------- */
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isId = (x) => typeof x === "string" && ID_RE.test(x);
const str = (x, n = 200000) => (x == null ? "" : String(x).slice(0, n));
const optDate = (x) => (typeof x === "string" && (x === "" || DATE_RE.test(x)) ? x : "");
const optNum = (x) => (typeof x === "number" && isFinite(x) ? x : undefined);
const revList = (x) => (Array.isArray(x) ? x.filter((n) => typeof n === "number" && isFinite(n)).slice(-30) : undefined);

function cleanMemory(r) {
  if (!r || typeof r !== "object" || !isId(r.id)) return null;
  const o = { ...r };
  o.cat = str(r.cat, 60);
  o.title = str(r.title, 500);
  o.text = str(r.text);
  o.reason = str(r.reason);
  o.result = str(r.result);
  o.status = STL[r.status] ? r.status : "unknown";
  o.date = optDate(r.date);
  o.active = r.active !== false;
  o.private = !!r.private;
  o.createdAt = optNum(r.createdAt) || 0;
  o.updatedAt = optNum(r.updatedAt) || 0;
  o.revs = revList(r.revs);
  for (const k of ["supersedes", "supersededBy"]) if (r[k] != null && !isId(r[k])) delete o[k];
  if (r.changeReason != null) o.changeReason = str(r.changeReason);
  return o;
}
const TASK_REP = { woche: "wöchentlich", monat: "monatlich", quartal: "vierteljährlich" };
function cleanTask(r) {
  if (!r || typeof r !== "object" || !isId(r.id)) return null;
  const o = { ...r };
  o.title = str(r.title, 500);
  o.prio = PR[r.prio] != null ? r.prio : "mittel";
  o.area = str(r.area, 60);
  o.due = optDate(r.due);
  o.done = !!r.done;
  o.doneAt = optNum(r.doneAt) || null;
  o.updatedAt = optNum(r.updatedAt) || 0;
  o.revs = revList(r.revs);
  if (r.fid != null) o.fid = str(r.fid, 80);
  if (r.src != null) o.src = str(r.src, 40);
  o.after = isId(r.after) ? r.after : "";
  if (r.decision) o.decision = true;
  if (r.why != null) o.why = str(r.why, 300);
  // ab 2.32: wiederkehrende Aufgaben (optional; ältere Versionen behalten die Felder unverändert)
  if (r.rep != null) TASK_REP[r.rep] ? (o.rep = r.rep) : delete o.rep;
  if (r.wdhNext != null) isId(r.wdhNext) ? (o.wdhNext = r.wdhNext) : delete o.wdhNext;
  // ab 2.33: geschätzter Zeitbedarf in Minuten (optional, 5–2400)
  if (r.min != null) Number.isFinite(Number(r.min)) && Number(r.min) >= 5 && Number(r.min) <= 2400 ? (o.min = Math.round(Number(r.min))) : delete o.min;
  // ab 2.67: Arbeitsergebnis eines übernommenen Arbeitspakets (Text, Art, wer, wann)
  // ab 2.68: Qualität (q), Zähler, fehlende Angaben und Stufe – optional, ältere Versionen verwerfen sie (sicher)
  if (r.paket != null)
    r.paket && typeof r.paket === "object"
      ? (o.paket = {
          id: str(r.paket.id, 80),
          art: str(r.paket.art, 20),
          titel: str(r.paket.titel, 120),
          text: str(r.paket.text, 4000),
          am: optDate(r.paket.am),
          durch: r.paket.durch === "auto" ? "auto" : "gruender",
          q: ["ergebnis", "geruest", "wiederholung"].includes(r.paket.q) ? r.paket.q : "",
          neu: Math.max(0, Math.min(999, Math.round(Number(r.paket.neu) || 0))),
          konkret: Math.max(0, Math.min(999, Math.round(Number(r.paket.konkret) || 0))),
          fehlt: Array.isArray(r.paket.fehlt) ? r.paket.fehlt.slice(0, 5).map((f) => str(f, 60)) : [],
          stufe: r.paket.stufe === "abgeschlossen" ? "abgeschlossen" : "vorbereitet",
          // ab 2.69: Befunde der fachlichen Prüfung (nur Text, gekürzt)
          ...(Array.isArray(r.paket.fach) ? { fach: r.paket.fach.slice(0, 6).map((f) => str(f, 140)) } : {}),
        })
      : delete o.paket;
  o.deleted = !!r.deleted;
  return o;
}
/* Berechtigung: nur bekannte, freigebbare Handlungen; Widerruf bleibt erhalten (Protokoll) */
function cleanGrant(r) {
  if (!r || typeof r !== "object" || !isId(r.id) || typeof GRANTABLE === "undefined" || !GRANTABLE[r.action]) return null;
  return {
    id: r.id,
    action: r.action,
    until: optDate(r.until),
    max: Math.max(1, Math.min(50, Math.round(optNum(r.max) || 1))),
    per: r.per === "tag" ? "tag" : "woche",
    note: str(r.note, 200),
    createdAt: optNum(r.createdAt) || 0,
    revokedAt: optNum(r.revokedAt) || null,
    updatedAt: optNum(r.updatedAt) || 0,
    revs: revList(r.revs),
  };
}
function cleanEntry(e) {
  if (!e || typeof e !== "object" || !isId(e.id)) return null;
  const v = Number(e.value);
  if (!isFinite(v)) return null;
  return {
    ...e,
    value: v,
    date: optDate(e.date),
    status: VS[e.status] ? e.status : "estimate",
    src: str(e.src || "manual", 40),
    note: str(e.note, 2000),
    deleted: !!e.deleted,
    updatedAt: optNum(e.updatedAt) || 0,
    revs: revList(e.revs),
  };
}
/* KI-Chat: nur bekannte Felder, begrenzte Längen; Aufträge nur mit bekannten Arten und Zuständen */
// Vollständige Listen (bis 2.17 fehlten u. a. „vorschlag“, „verworfen“, „doppelt“, „laeuft“ und „measure.add“ – beim
// Empfang vom anderen Gerät wurde daraus „fehler“ bzw. der Auftrag fiel weg; das erzeugte auch Scheinkonflikte)
const CHAT_ACT_TYPES = ["task.add", "task.done", "drafts", "repair", "memory.add", "task.delete", "measure.add"];
const CHAT_ACT_STATES = ["offen", "vorschlag", "laeuft", "erledigt", "abgelehnt", "verworfen", "doppelt", "fehler", "rueckgaengig"];
function cleanChat(r) {
  if (!r || typeof r !== "object" || !isId(r.id)) return null;
  return { id: r.id, title: str(r.title, 80) || "Chat", createdAt: optNum(r.createdAt) || 0, updatedAt: optNum(r.updatedAt) || 0, deleted: !!r.deleted, ...(optNum(r.deletedAt) ? { deletedAt: optNum(r.deletedAt) } : {}), auto: !!r.auto, summary: str(r.summary, 6000), summaryAt: optNum(r.summaryAt), topic: str(r.topic, 40), revs: revList(r.revs) };
}
function cleanChatMsg(r) {
  if (!r || typeof r !== "object" || !isId(r.id) || !isId(r.chat) || !["user", "assistant"].includes(r.role)) return null;
  const o = { id: r.id, chat: r.chat, role: r.role, text: str(r.text, 20000), at: optNum(r.at) || 0, via: r.via === "voice" ? "voice" : "text", updatedAt: optNum(r.updatedAt) || 0, deleted: !!r.deleted, revs: revList(r.revs) };
  if (r.engine === "ki" || r.engine === "lokal") o.engine = r.engine;
  if (Array.isArray(r.blocks)) o.blocks = r.blocks.slice(0, 60).filter((b) => b && typeof b === "object").map((b) => ({ k: ["h", "fakt", "test", "annahme", "empfehlung", "hinweis", "ki"].includes(b.k) ? b.k : "hinweis", t: str(b.t, 4000) }));
  if (Array.isArray(r.actions))
    o.actions = r.actions
      .slice(0, 10)
      .filter((x) => x && CHAT_ACT_TYPES.includes(x.type) && isId(x.id))
      .map((x) => ({ id: x.id, type: x.type, title: str(x.title, 300), lvl: Number(x.lvl) || 0, status: CHAT_ACT_STATES.includes(x.status) ? x.status : "fehler", ...(x.note ? { note: str(x.note, 300) } : {}), ...(typeof x.key === "string" && x.key ? { key: str(x.key, 400) } : {}), args: x.args && typeof x.args === "object" ? JSON.parse(JSON.stringify(x.args).slice(0, 20000) || "{}") : {}, ...(x.undo && typeof x.undo === "object" ? { undo: x.undo } : {}) }));
  return o;
}
function cleanMetric(r) {
  if (!r || typeof r !== "object" || !isId(r.id)) return null;
  const entries = [];
  let bad = 0;
  for (const e of Array.isArray(r.entries) ? r.entries : []) {
    const c = cleanEntry(e);
    c ? entries.push(c) : bad++;
  }
  const o = {
    ...r,
    key: str(r.key, 40),
    name: str(r.name, 120),
    unit: str(r.unit, 10),
    dir: ["up", "down", "neutral"].includes(r.dir) ? r.dir : "neutral",
    goal: r.goal == null ? "" : str(r.goal, 30),
    entries,
    updatedAt: optNum(r.updatedAt) || 0,
  };
  o.goalAt = optNum(r.goalAt);
  o.goalRevs = revList(r.goalRevs);
  return { m: o, bad };
}
function cleanMeetup(r) {
  if (!r || typeof r !== "object") return null;
  return {
    date: optDate(r.date),
    place: str(r.place, 200),
    goal: r.goal == null ? "" : str(r.goal, 30),
    note: str(r.note),
    updatedAt: optNum(r.updatedAt) || 0,
    revs: revList(r.revs),
  };
}

const PSTAT = ["entwurf", "freigegeben", "veroeffentlicht", "abgelehnt"];
function cleanPost(r) {
  if (!r || typeof r !== "object" || !isId(r.id)) return null;
  const sl = (Array.isArray(r.slides) ? r.slides : []).slice(0, 10).map((s) => ({ template: TEMPLATES.includes(s && s.template) ? s.template : "cover", title: str(s && s.title, 200), text: str(s && s.text, 600), details: str(s && s.details, 200) }));
  const num = (v) => (typeof v === "number" && isFinite(v) && v >= 0 ? v : null);
  return {
    ...r,
    status: PSTAT.includes(r.status) ? r.status : "entwurf",
    date: optDate(r.date),
    time: /^\d{2}:\d{2}$/.test(r.time || "") ? r.time : "18:00",
    pillar: PILLARS.some((p) => p.id === r.pillar) ? r.pillar : "community",
    type: PTYPES[r.type] ? r.type : "einzelbild",
    title: str(r.title, 120),
    hook: str(r.hook, 300),
    caption: str(r.caption, 6000),
    hashtags: (Array.isArray(r.hashtags) ? r.hashtags : []).map((h) => str(h, 60)).filter((h) => /^#[0-9A-Za-zÄÖÜäöüß_]+$/.test(h)).slice(0, 8),
    slides: sl.length ? sl : [{ template: "cover", title: "", text: "", details: "" }],
    story: str(r.story, 300),
    reel: r.reel && typeof r.reel === "object" ? { script: str(r.reel.script, 3000), shots: (Array.isArray(r.reel.shots) ? r.reel.shots : []).map((s) => str(s, 300)).slice(0, 20) } : null,
    metrics: r.metrics && typeof r.metrics === "object" ? Object.fromEntries(["reach", "likes", "comments", "saves", "shares", "follows", "at"].map((k) => [k, num(r.metrics[k])])) : null,
    warnings: (Array.isArray(r.warnings) ? r.warnings : []).map((w) => str(w, 300)).slice(0, 10),
    hints: (Array.isArray(r.hints) ? r.hints : []).map((w) => str(w, 300)).slice(0, 12),
    variant: Number.isInteger(r.variant) && r.variant >= 0 && r.variant < DESIGNS.length ? r.variant : 0,
    photo: r.photo && typeof r.photo === "object" && /^ph-[A-Za-z0-9_-]{4,40}$/.test(r.photo.id || "") ? { id: r.photo.id, consent: !!r.photo.consent, note: str(r.photo.note, 160) } : null,
    kind: KINDS[r.kind] ? r.kind : undefined,
    angle: str(r.angle, 120),
    confirmed: !!r.confirmed,
    deleted: !!r.deleted,
    updatedAt: optNum(r.updatedAt) || 0,
    revs: revList(r.revs),
  };
}
function cleanBrand(r) {
  if (!r || typeof r !== "object") return null;
  const o = {};
  for (const k of ["name", "website", "region", "handle", "signup", "font", "audience", "tone", "hashtags", "avoid"]) if (r[k] != null) o[k] = str(r[k], 600);
  o.colors = {};
  for (const k in BRAND_DEFAULT.colors) o.colors[k] = /^#[0-9a-fA-F]{6}$/.test((r.colors || {})[k] || "") ? r.colors[k] : BRAND_DEFAULT.colors[k];
  o.colorsConfirmed = !!r.colorsConfirmed;
  // ab 2.46: Stand des Anmeldewegs (bestätigt für die neue Kunden-App / nur historisch / offen). Fehlt die Angabe: offen.
  o.signupStatus = SIGNUP_STATUS[r.signupStatus] ? r.signupStatus : "offen";
  o.goals = Array.isArray(r.goals) ? r.goals.map((g) => str(g, 200)).slice(0, 10) : BRAND_DEFAULT.goals;
  o.updatedAt = optNum(r.updatedAt) || 0;
  o.revs = revList(r.revs);
  return { ...BRAND_DEFAULT, ...o };
}
function cleanSettings(r) {
  if (!r || typeof r !== "object") return null;
  const days = Array.isArray(r.days) ? [...new Set(r.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))] : SETTINGS_DEFAULT.days;
  return { perWeek: days.length || 3, days: days.length ? days : SETTINGS_DEFAULT.days, time: /^\d{2}:\d{2}$/.test(r.time || "") ? r.time : "18:00", reelsPerMonth: Math.max(0, Math.min(8, Number(r.reelsPerMonth) || 0)), updatedAt: optNum(r.updatedAt) || 0, revs: revList(r.revs) };
}

/* Erkennt das Format: eigenes Backup-Format (ab 2.1), alte Rohdaten (Version 1/2) oder Kennzahlen-Import. */
function parseBackup(text) {
  let j;
  try {
    j = JSON.parse(String(text || "").trim());
  } catch (e) {
    return { ok: false, error: "Kein gültiges Backup (Text unvollständig oder beschädigt)" };
  }
  if (!j || typeof j !== "object") return { ok: false, error: "Kein gültiges Backup" };
  if (Array.isArray(j.values)) return { ok: true, kind: "values", values: j.values };
  let env = null,
    data = j;
  if (j.format === "vivalink-backup") {
    env = j;
    data = j.data;
  }
  // Schutz vor Demodaten: Backups der Testversion werden in der echten App nicht übernommen
  if (!IS_TEST && ((env && env.channel === "test") || (data && typeof data.dev === "string" && data.dev.startsWith("demo-"))))
    return { ok: false, error: "Dieses Backup stammt aus der Testversion „VL Test“ (künstliche Daten) und wird in der echten App nicht übernommen." };
  if (!data || !Array.isArray(data.memory) || !Array.isArray(data.tasks))
    return { ok: false, error: "Kein gültiges Backup (Gedächtnis oder Aufgaben fehlen)" };
  return { ok: true, kind: "state", env, data, aitest: env && Array.isArray(env.aitest) ? env.aitest : null, schema: (env && env.schema) || data.v || 1 };
}

function cleanIncoming(data, aitest) {
  const out = { memory: [], tasks: [], metrics: [], meetup: null, suggest: {}, aitest: [], posts: [], brand: null, settings: null, grants: [], fin: [], dec: [], belege: [], chats: [], chatMsgs: [], skipped: 0 };
  for (const r of Array.isArray(data.chats) ? data.chats : []) {
    const c = cleanChat(r);
    c ? out.chats.push(c) : out.skipped++;
  }
  for (const r of Array.isArray(data.chatMsgs) ? data.chatMsgs : []) {
    const c = cleanChatMsg(r);
    c ? out.chatMsgs.push(c) : out.skipped++;
  }
  for (const r of Array.isArray(data.grants) ? data.grants : []) {
    const c = cleanGrant(r);
    c ? out.grants.push(c) : out.skipped++;
  }
  for (const r of (Array.isArray(data.fin) ? data.fin : []).slice(0, typeof FIN_MAX === "number" ? FIN_MAX : 5000)) {
    const c = typeof cleanFin === "function" ? cleanFin(r) : null;
    c ? out.fin.push(c) : out.skipped++;
  }
  for (const r of (Array.isArray(data.dec) ? data.dec : []).slice(0, typeof DEC_MAX === "number" ? DEC_MAX : 200)) {
    const c = typeof cleanDec === "function" ? cleanDec(r) : null;
    c ? out.dec.push(c) : out.skipped++;
  }
  for (const r of (Array.isArray(data.belege) ? data.belege : []).slice(0, typeof BELEG_MAX === "number" ? BELEG_MAX : 500)) {
    const c = typeof cleanBeleg === "function" ? cleanBeleg(r) : null;
    c ? out.belege.push(c) : out.skipped++;
  }
  const st = data.studio && typeof data.studio === "object" ? data.studio : null;
  if (st) {
    for (const r of Array.isArray(st.posts) ? st.posts : []) {
      const c = cleanPost(r);
      c && !(c.demo && !IS_TEST) ? out.posts.push(c) : out.skipped++;
    }
    out.brand = cleanBrand(st.brand);
    out.settings = cleanSettings(st.settings);
  }
  for (const r of data.memory) {
    const c = cleanMemory(r);
    c ? out.memory.push(c) : out.skipped++;
  }
  for (const r of data.tasks) {
    const c = cleanTask(r);
    c ? out.tasks.push(c) : out.skipped++;
  }
  for (const r of Array.isArray(data.metrics) ? data.metrics : []) {
    const c = cleanMetric(r);
    if (!c) {
      out.skipped++;
      continue;
    }
    out.skipped += c.bad;
    out.metrics.push(c.m);
  }
  out.meetup = cleanMeetup(data.meetup);
  if (data.suggest && typeof data.suggest === "object")
    for (const k in data.suggest) {
      const s = data.suggest[k];
      if (/^[A-Za-z0-9_-]{1,80}$/.test(k) && s && typeof s === "object")
        out.suggest[k] = { until: optDate(s.until), mode: s.mode === "nope" ? "nope" : "later", at: optNum(s.at) || 0, sev: [0, 1, 2, 3].includes(s.sev) ? s.sev : null, n: Math.min(4, Math.max(1, optNum(s.n) || 1)) };
    }
  for (const x of Array.isArray(aitest) ? aitest : []) {
    if (x && isId(x.id)) out.aitest.push(x);
    else out.skipped++;
  }
  return out;
}

/* ---------- Zusammenführen ---------- */
const META = ["updatedAt", "revs"];
/* Vergleich des Inhalts: leere Werte (fehlend, null, false, "") gelten als gleich,
   damit ein unverändertes Backup nie als Konflikt erscheint. */
const same = (a, b, ignore = []) => {
  const strip = (o) => {
    const c = { ...o };
    for (const k of META.concat(ignore)) delete c[k];
    for (const k of Object.keys(c)) if (c[k] == null || c[k] === false || c[k] === "") delete c[k];
    return JSON.stringify(Object.keys(c).sort().map((k) => [k, c[k]]));
  };
  return strip(a) === strip(b);
};
/* Liefert: "same" | "keep" (lokal neuer) | "take" (Import neuer, reine Weiterentwicklung)
   | "conflict-local" / "conflict-take" (beide unabhängig geändert; Gewinner = neuerer Stand). */
/* Gleicher Inhalt mit unterschiedlichem Stand (z. B. beide Geräte haben dasselbe Meetup-Datum unabhängig aus der
   Verwaltung übernommen): beide Stände als Vorgänger merken. Sonst gilt eine spätere, ganz normale Änderung auf einem
   Gerät für das andere als „unabhängig geändert“ und erscheint fälschlich als Konflikt (behoben in 2.36.0). */
function absorbRevs(loc, inc) {
  const lu = loc.updatedAt || 0,
    iu = inc.updatedAt || 0;
  if (lu === iu) return false;
  const hi = Math.max(lu, iu);
  loc.revs = [...new Set([...(loc.revs || []), ...(inc.revs || []), lu, iu].filter((x) => x && x !== hi))].sort((x, y) => x - y).slice(-30);
  loc.updatedAt = hi;
  return true;
}
function compareRec(loc, inc, ignore = []) {
  if (same(loc, inc, ignore)) {
    absorbRevs(loc, inc);
    return "same";
  }
  const lu = loc.updatedAt || 0,
    iu = inc.updatedAt || 0;
  const incNewer = iu > lu;
  const newer = incNewer ? inc : loc,
    older = incNewer ? loc : inc;
  const ff = (older.updatedAt || 0) === 0 || (newer.revs || []).includes(older.updatedAt);
  if (ff) return incNewer ? "take" : "keep";
  return incNewer ? "conflict-take" : "conflict-local";
}
const summary = (coll, r) =>
  coll === "metric-entry"
    ? { value: r.value, date: r.date, status: r.status, deleted: !!r.deleted }
    : coll === "metric-goal"
      ? { goal: r.goal }
      : coll === "meetup"
        ? { date: r.date, place: r.place, goal: r.goal }
        : { title: r.title };
function addConflict(T, rep, c) {
  const key = c.coll + ":" + c.ref + ":" + (c.other.updatedAt || c.other.goalAt || 0);
  if (T.conflicts.some((x) => x.key === key)) return;
  T.conflicts.push({ id: uid(), key, at: Date.now(), resolved: false, ...c });
  rep.conflicts++;
}

/* ---------- KI-Chat: eindeutige Änderungen verlustfrei zusammenführen (ab 2.17) ----------
   Chats und Nachrichten werden auf beiden Geräten oft gleichzeitig benutzt. Echte Konflikte sind selten: Nachrichtentext,
   Rolle und Zuordnung ändern sich nie; Aufträge in einer Nachricht ändern nur ihren Zustand (Vorschlag → erledigt …).
   Zusammengeführt wird feldweise; das Ergebnis ist auf beiden Geräten gleich (gleicher Stand, beide Vorgänger bekannt),
   damit es kein Hin und Her gibt. Nur wirklich widersprüchliche Änderungen (verschiedener Text, zwei verschiedene
   eigene Chat-Namen) brauchen eine Entscheidung. */
const ACT_RANK = { offen: 1, vorschlag: 1, laeuft: 2, fehler: 2, doppelt: 3, abgelehnt: 3, verworfen: 3, erledigt: 4, rueckgaengig: 5 };
function mergeAction(x, y, newer) {
  let w;
  if (x.status === y.status) w = newer;
  else if (x.status === "fehler" || y.status === "fehler") w = x.status === "fehler" ? y : x; // „fehler“ kann ein Übertragungsfehler bis 2.17 sein
  else w = (ACT_RANK[x.status] || 0) >= (ACT_RANK[y.status] || 0) ? x : y;
  const o = w === x ? y : x;
  const r = { ...o, ...w };
  if (!r.undo && (x.undo || y.undo)) r.undo = x.undo || y.undo;
  if (!r.key && (x.key || y.key)) r.key = x.key || y.key;
  if (!r.note && (x.note || y.note)) r.note = x.note || y.note;
  return r;
}
function mergeChatRec(coll, a, b) {
  const bNewer = (b.updatedAt || 0) > (a.updatedAt || 0);
  const n = bNewer ? b : a,
    o = bNewer ? a : b;
  const r = { ...o, ...n };
  let real = false;
  if (coll === "chats") {
    if ((a.title || "") !== (b.title || "")) {
      if (!a.auto && !b.auto) real = true; // zweimal von Hand unterschiedlich benannt
      else if (!a.auto || !b.auto) (r.title = (!a.auto ? a : b).title), (r.auto = false); // eigener Name schlägt automatischen
      else r.title = n.title;
    }
    if (a.deleted || b.deleted) (r.deleted = true), (r.deletedAt = Math.max(a.deletedAt || 0, b.deletedAt || 0) || (a.deleted ? a.updatedAt : b.updatedAt));
  } else {
    if ((a.text || "") !== (b.text || "") || a.role !== b.role || a.chat !== b.chat) real = true;
    r.deleted = !!(a.deleted || b.deleted);
    const A = a.actions || [],
      B = b.actions || [];
    if (A.length || B.length) {
      const ids = [...new Set([...A, ...B].map((x) => x.id))];
      r.actions = ids.map((id) => {
        const x = A.find((y) => y.id === id),
          y = B.find((z) => z.id === id);
        return x && y ? mergeAction(x, y, bNewer ? y : x) : { ...(x || y) };
      });
    }
    if (!(n.blocks && n.blocks.length) && o.blocks) r.blocks = o.blocks;
  }
  if (!r.deleted) delete r.deletedAt;
  r.revs = [...new Set([...(a.revs || []), ...(b.revs || []), a.updatedAt, b.updatedAt].filter(Boolean))].sort((x, y) => x - y).slice(-30);
  r.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0) + 1;
  return { rec: r, real };
}
const chatNorm = (coll, r) => (coll === "chatMsgs" ? cleanChatMsg(r) || r : coll === "chats" ? cleanChat(r) || r : r);

function mergeList(T, list, coll, incList, rep, ignore = []) {
  const isChat = coll === "chats" || coll === "chatMsgs";
  for (const r of incList) {
    const i = list.findIndex((x) => x.id === r.id);
    if (i < 0) {
      list.push(r);
      rep.added++;
      continue;
    }
    const loc = list[i],
      res = compareRec(isChat ? chatNorm(coll, loc) : loc, r, ignore);
    if (res === "same") continue;
    if (isChat && (res === "conflict-take" || res === "conflict-local")) {
      const m = mergeChatRec(coll, loc, r);
      if (!m.real) {
        list[i] = m.rec;
        rep.updated++;
        rep.autoMerged = (rep.autoMerged || 0) + 1;
        continue;
      }
    }
    if (res === "take") {
      list[i] = r;
      rep.updated++;
    } else if (res === "conflict-take" || res === "conflict-local") {
      const win = res === "conflict-take" ? r : loc,
        lose = res === "conflict-take" ? loc : r;
      if (res === "conflict-take") list[i] = r;
      addConflict(T, rep, { kind: "record", coll, ref: r.id, mid: rep.mid, kept: clone(win), other: clone(lose) });
      if (res === "conflict-take") rep.updated++;
    }
  }
}

/* Führt einen geprüften Import in T zusammen (T = S oder eine Kopie für die Vorschau). */
function mergeInto(T, inc) {
  const rep = { added: 0, updated: 0, conflicts: 0, skipped: inc.skipped || 0, forks: 0 };
  // Gedächtnis: Inhalt vergleichen; active/supersededBy werden über die Verzweigungserkennung behandelt.
  for (const r of inc.memory) {
    const i = T.memory.findIndex((x) => x.id === r.id);
    if (i < 0) {
      T.memory.push(r);
      rep.added++;
      continue;
    }
    const loc = T.memory[i];
    const res = compareRec(loc, r, ["active", "supersededBy"]);
    if (res === "same") {
      // Gleicher Inhalt: Ersetzungsstatus von beiden Seiten übernehmen (ersetzt bleibt ersetzt).
      if (loc.active !== r.active || loc.supersededBy !== r.supersededBy) {
        const sb = loc.supersededBy || r.supersededBy;
        const changed = loc.active !== (loc.active && r.active) || loc.supersededBy !== sb;
        loc.active = loc.active && r.active;
        loc.supersededBy = sb;
        if (!loc.supersededBy) delete loc.supersededBy;
        loc.updatedAt = Math.max(loc.updatedAt || 0, r.updatedAt || 0);
        if (changed) rep.updated++;
      }
      continue;
    }
    mergeList(T, T.memory, "memory", [r], rep, ["active", "supersededBy"]);
  }
  mergeList(T, T.tasks, "tasks", inc.tasks, rep);
  // KI-Chat: Chats wie Aufgaben; Nachrichten nur hinzufügen bzw. neuere übernehmen; gelöschte Chats ohne Nachrichten
  if (!Array.isArray(T.chats)) T.chats = [];
  if (!Array.isArray(T.chatMsgs)) T.chatMsgs = [];
  mergeList(T, T.chats, "chats", inc.chats || [], rep, ["summary", "summaryAt", "topic"]);
  mergeList(T, T.chatMsgs, "chatMsgs", inc.chatMsgs || [], rep);
  for (const c of T.chats.filter((x) => x.deleted)) {
    const since = c.deletedAt || c.updatedAt || 0;
    if (T.chatMsgs.some((m) => m.chat === c.id && !m.deleted && (m.at || 0) > since)) {
      c.deleted = false;
      delete c.deletedAt;
      c.revs = [...new Set([...(c.revs || []), c.updatedAt].filter(Boolean))].slice(-30);
      c.updatedAt = (c.updatedAt || 0) + 1;
      logEvent("info", "sync.chat", "Gelöschter Chat wurde auf dem anderen Gerät weitergeführt – bleibt erhalten");
    }
  }
  const gone = new Set(T.chats.filter((c) => c.deleted).map((c) => c.id));
  if (gone.size) T.chatMsgs = T.chatMsgs.filter((m) => !gone.has(m.chat));
  if (!Array.isArray(T.grants)) T.grants = [];
  mergeList(T, T.grants, "grants", inc.grants || [], rep);
  if (!Array.isArray(T.fin)) T.fin = [];
  mergeList(T, T.fin, "fin", inc.fin || [], rep);
  if (!Array.isArray(T.dec)) T.dec = [];
  mergeList(T, T.dec, "dec", inc.dec || [], rep);
  if (!Array.isArray(T.belege)) T.belege = [];
  mergeList(T, T.belege, "belege", inc.belege || [], rep);
  for (const r of inc.metrics) {
    const m = T.metrics.find((x) => x.id === r.id);
    if (!m) {
      T.metrics.push(r);
      rep.added++;
      continue;
    }
    rep.mid = m.id;
    mergeList(T, m.entries, "metric-entry", r.entries, rep);
    rep.mid = undefined;
    // Ziel getrennt versioniert (goalAt / goalRevs)
    const lg = { goal: m.goal, updatedAt: m.goalAt || (m.goal !== "" && m.goal != null ? m.updatedAt || 0 : 0), revs: m.goalRevs },
      ig = { goal: r.goal, updatedAt: r.goalAt || (r.goal !== "" && r.goal != null ? r.updatedAt || 0 : 0), revs: r.goalRevs };
    const res = compareRec(lg, ig);
    if (res === "same" && lg.updatedAt && lg.updatedAt !== (m.goalAt || 0)) {
      m.goalAt = lg.updatedAt;
      m.goalRevs = lg.revs;
    }
    if (res === "take" || res === "conflict-take") {
      if (res === "conflict-take") addConflict(T, rep, { kind: "record", coll: "metric-goal", ref: m.id, kept: { goal: ig.goal, updatedAt: ig.updatedAt }, other: { goal: lg.goal, updatedAt: lg.updatedAt } });
      m.goal = ig.goal;
      m.goalAt = ig.updatedAt;
      m.goalRevs = [...new Set([...(lg.revs || []), ...(ig.revs || []), lg.updatedAt].filter(Boolean))].slice(-30);
      rep.updated++;
    } else if (res === "conflict-local")
      addConflict(T, rep, { kind: "record", coll: "metric-goal", ref: m.id, kept: { goal: lg.goal, updatedAt: lg.updatedAt }, other: { goal: ig.goal, updatedAt: ig.updatedAt } });
    m.updatedAt = Math.max(m.updatedAt || 0, r.updatedAt || 0);
  }
  if (inc.meetup) {
    const loc = T.meetup,
      res = compareRec(loc, inc.meetup);
    if (res === "take") (T.meetup = inc.meetup), rep.updated++;
    else if (res === "conflict-take" || res === "conflict-local") {
      const take = res === "conflict-take";
      addConflict(T, rep, { kind: "record", coll: "meetup", ref: "meetup", kept: clone(take ? inc.meetup : loc), other: clone(take ? loc : inc.meetup) });
      if (take) (T.meetup = inc.meetup), rep.updated++;
    }
  }
  // Instagram-Studio: Beiträge wie Aufgaben (mit Konflikterkennung), Profil und Rhythmus als Ganzes
  if (T.studio) {
    mergeList(T, T.studio.posts, "posts", inc.posts || [], rep, ["warnings", "hints"]);
    for (const k of ["brand", "settings"]) {
      if (!inc[k]) continue;
      const res = compareRec(T.studio[k], inc[k]);
      if (res === "take") (T.studio[k] = inc[k]), rep.updated++;
      else if (res === "conflict-take" || res === "conflict-local") {
        const take = res === "conflict-take";
        addConflict(T, rep, { kind: "record", coll: k, ref: k, kept: clone(take ? inc[k] : T.studio[k]), other: clone(take ? T.studio[k] : inc[k]) });
        if (take) (T.studio[k] = inc[k]), rep.updated++;
      }
    }
  }
  for (const k in inc.suggest) {
    const r = inc.suggest[k];
    if (!T.suggest[k] || (r.at || 0) > (T.suggest[k].at || 0)) T.suggest[k] = r;
  }
  rep.forks = detectForks(T, rep);
  autoResolveChatConflicts(T);
  cfUeberholtAufloesen(T);
  return rep;
}

/* Verzweigung: derselbe Eintrag wurde auf zwei Geräten unterschiedlich geändert → mehrere Nachfolger. */
function detectForks(T, rep) {
  let n = 0;
  const kids = {};
  for (const m of T.memory) if (m.supersedes) (kids[m.supersedes] = kids[m.supersedes] || []).push(m);
  for (const pid in kids) {
    const ks = kids[pid].filter((m) => m.active);
    if (kids[pid].length < 2 || ks.length < 2) continue;
    const key = "fork:" + pid + ":" + ks.map((k) => k.id).sort().join(",");
    if (T.conflicts.some((x) => x.key === key)) continue;
    T.conflicts.push({ id: uid(), key, kind: "fork", coll: "memory", ref: pid, options: ks.map((k) => k.id), at: Date.now(), resolved: false });
    n++;
    if (rep) rep.conflicts++;
  }
  return n;
}

function resolveConflict(id, choice) {
  const c = S.conflicts.find((x) => x.id === id);
  if (!c || c.resolved) return false;
  if (c.kind === "fork") {
    const parent = S.memory.find((m) => m.id === c.ref);
    if (choice !== "both") {
      if (!c.options.includes(choice)) return false;
      for (const oid of c.options) {
        const m = S.memory.find((x) => x.id === oid);
        if (!m) continue;
        m.active = oid === choice;
        if (oid !== choice) m.discarded = "Konflikt " + new Date().toLocaleDateString("de-DE");
        touch(m);
      }
      if (parent) (parent.supersededBy = choice), touch(parent);
    }
  } else if (choice === "other" && cfUeberholt(c)) {
    // ab 2.45: der Eintrag wurde nach beiden Konfliktversionen geändert – die ältere Version überschreibt ihn nie
    Object.assign(c, { resolved: true, resolvedAt: Date.now(), choice: "keep", auto: "überholt – neuerer Wert bleibt" });
    return true;
  } else if (choice === "other") {
    // Die gewählte Version wird neuer als beide Ausgangsstände und kennt beide als Vorgänger.
    // So entsteht beim erneuten Einlesen desselben Backups kein neuer Konflikt.
    const o = clone(c.other);
    const lift = (x) => {
      x.revs = [...new Set([...(x.revs || []), ...(c.kept.revs || []), c.kept.updatedAt, c.other.updatedAt].filter(Boolean))].slice(-30);
      x.updatedAt = Math.max(x.updatedAt || 0, c.kept.updatedAt || 0);
      touch(x);
      return x;
    };
    if (["tasks", "memory", "posts", "grants", "fin", "dec", "belege", "chats", "chatMsgs"].includes(c.coll)) {
      const list = c.coll === "posts" ? S.studio.posts : S[c.coll],
        i = list.findIndex((x) => x.id === c.ref);
      lift(o);
      if (i < 0) list.push(o);
      else list[i] = c.coll === "memory" ? { ...o, active: list[i].active, supersededBy: list[i].supersededBy } : o;
    } else if (c.coll === "metric-entry") {
      const m = S.metrics.find((x) => x.id === c.mid);
      if (m) {
        const i = m.entries.findIndex((x) => x.id === c.ref);
        lift(o);
        if (i < 0) m.entries.push(o);
        else m.entries[i] = o;
      }
    } else if (c.coll === "metric-goal") {
      const m = S.metrics.find((x) => x.id === c.ref);
      if (m) {
        m.goalRevs = [...new Set([...(m.goalRevs || []), m.goalAt, c.kept.updatedAt, c.other.updatedAt].filter(Boolean))].slice(-30);
        m.goal = o.goal;
        m.goalAt = Math.max(Date.now(), (m.goalAt || 0) + 1, (c.kept.updatedAt || 0) + 1);
      }
    } else if (c.coll === "meetup") S.meetup = lift(o);
    else if (c.coll === "brand" || c.coll === "settings") S.studio[c.coll] = lift(o);
  } else if (choice !== "keep") return false;
  else if (c.kind === "record") {
    // „Behalten“: der aktuelle Stand kennt die verworfene Version als Vorgänger. So übernimmt das andere Gerät ihn
    // als normale Weiterentwicklung, und derselbe Konflikt erscheint dort nicht erneut (ab 2.36.0).
    const ou = c.other && c.other.updatedAt;
    let x = null;
    if (["tasks", "memory", "posts", "grants", "fin", "dec", "belege", "chats", "chatMsgs"].includes(c.coll)) x = (c.coll === "posts" ? (S.studio && S.studio.posts) || [] : S[c.coll] || []).find((y) => y.id === c.ref);
    else if (c.coll === "metric-entry") {
      const m = S.metrics.find((y) => y.id === c.mid);
      x = m && m.entries.find((y) => y.id === c.ref);
    } else if (c.coll === "meetup") x = S.meetup;
    else if ((c.coll === "brand" || c.coll === "settings") && S.studio) x = S.studio[c.coll];
    else if (c.coll === "metric-goal") {
      const m = S.metrics.find((y) => y.id === c.ref);
      if (m && ou) {
        m.goalRevs = [...new Set([...(m.goalRevs || []), m.goalAt, ou].filter(Boolean))].slice(-30);
        m.goalAt = Math.max(Date.now(), (m.goalAt || 0) + 1);
      }
    }
    if (x && ou) {
      x.revs = [...new Set([...(x.revs || []), ou].filter(Boolean))].slice(-30);
      touch(x);
    }
  }
  c.resolved = true;
  c.choice = choice;
  c.resolvedAt = Date.now();
  logEvent("info", "conflict.resolved", c.kind + "/" + c.coll + " → " + (choice === "keep" || choice === "other" || choice === "both" ? choice : "version"));
  return true;
}
const openConflicts = (T = S) => (T.conflicts || []).filter((c) => !c.resolved);
/* ab 2.45: überholte Konflikte. Ursache „Nächstes Meetup: unterschiedlich geändert“ (erkannt 09.12., Versionen 09.12./12.12.,
   aktuell 18.12.): der Konflikt verglich nur die beiden Stände zum Erkennungszeitpunkt; eine spätere Änderung desselben
   Eintrags wurde nie berücksichtigt – „Andere Version übernehmen“ hätte den neueren Wert überschrieben.
   Jetzt: ist der aktuelle Eintrag NACH beiden Konfliktversionen geändert worden, ist der Konflikt überholt. Er wird ohne
   Datenänderung als „überholt“ abgeschlossen (die Konfliktgeschichte bleibt erhalten). Gedächtnis-Verzweigungen (Dubletten-
   Kategorie, bewusst aus) werden NICHT angefasst. */
function cfAktuell(c, T = S) {
  if (!c || c.kind !== "record") return null;
  if (["tasks", "memory", "posts", "grants", "fin", "dec", "belege", "chats", "chatMsgs"].includes(c.coll)) return (c.coll === "posts" ? (T.studio && T.studio.posts) || [] : T[c.coll] || []).find((y) => y && y.id === c.ref) || null;
  if (c.coll === "metric-entry") {
    const m = (T.metrics || []).find((y) => y.id === c.mid);
    return (m && (m.entries || []).find((y) => y.id === c.ref)) || null;
  }
  if (c.coll === "meetup") return T.meetup || null;
  if ((c.coll === "brand" || c.coll === "settings") && T.studio) return T.studio[c.coll] || null;
  return null;
}
function cfUeberholt(c, T = S) {
  const cur = cfAktuell(c, T);
  if (!cur || !cur.updatedAt) return null;
  const a = (c.kept && c.kept.updatedAt) || 0,
    b = (c.other && c.other.updatedAt) || 0;
  if (!a || !b || cur.updatedAt <= Math.max(a, b)) return null;
  return cur;
}
function cfUeberholtAufloesen(T = S) {
  let n = 0;
  for (const c of openConflicts(T).filter((x) => x.kind === "record" && x.coll !== "chats" && x.coll !== "chatMsgs")) {
    const cur = cfUeberholt(c, T);
    if (!cur) continue;
    Object.assign(c, { resolved: true, resolvedAt: Date.now(), choice: "keep", auto: "überholt durch neuere Änderung vom " + new Date(cur.updatedAt).toLocaleDateString("de-DE"), current: clone(cur) });
    n++;
  }
  return n;
}
/* Bestehende (vor 2.17 entstandene) Konflikte bei KI-Chats: eindeutig zusammenführbare werden automatisch gelöst –
   der aktuelle Stand wird mit der anderen Version verlustfrei zusammengeführt (z. B. Auftragszustände wiederhergestellt).
   Nur echte Widersprüche bleiben zur Entscheidung offen. */
function autoResolveChatConflicts(T = S) {
  let n = 0;
  for (const c of openConflicts(T).filter((x) => x.kind === "record" && (x.coll === "chats" || x.coll === "chatMsgs"))) {
    const list = T[c.coll] || [];
    const i = list.findIndex((x) => x.id === c.ref);
    const cur = i >= 0 ? list[i] : null;
    const other = c.other && typeof c.other === "object" ? c.other : null;
    if (!cur && c.coll === "chatMsgs" && other && (T.chats || []).some((x) => x.id === other.chat && x.deleted)) {
      Object.assign(c, { resolved: true, resolvedAt: Date.now(), auto: "Chat inzwischen gelöscht", choice: "keep" });
      n++;
      continue;
    }
    if (!cur || !other) continue;
    const m = mergeChatRec(c.coll, cur, other);
    if (m.real) continue;
    const curN = chatNorm(c.coll, cur);
    if (!same(curN, chatNorm(c.coll, m.rec))) list[i] = m.rec;
    Object.assign(c, { resolved: true, resolvedAt: Date.now(), auto: "automatisch verlustfrei zusammengeführt", choice: "merge" });
    n++;
  }
  if (n) logEvent("info", "conflict.auto", pl(n, "Chat-Konflikt", "Chat-Konflikte") + " automatisch zusammengeführt");
  return n;
}

/* ---------- Backup-Format mit Prüfsumme ---------- */
async function sha256(text) {
  try {
    if (!(window.crypto && crypto.subtle)) return null;
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    return null;
  }
}
const payloadOf = (data, aitest) => JSON.stringify({ data, aitest });
async function makeBackup() {
  const data = clone(S),
    aitest = (await aiLoad()) || [];
  return {
    format: "vivalink-backup",
    schema: SCHEMA,
    app: APP_VERSION,
    createdAt: new Date().toISOString(),
    device: S.dev,
    channel: IS_TEST ? "test" : "prod",
    sha256: await sha256(payloadOf(data, aitest)),
    data,
    aitest,
  };
}
/* Prüft ein Backup ohne etwas zu verändern. */
async function inspectBackup(text) {
  const p = parseBackup(text);
  if (!p.ok) return p;
  if (p.kind === "values") return { ...p, count: p.values.length };
  let sum = "legacy";
  if (p.env) {
    if (!p.env.sha256) sum = "missing";
    else {
      const h = await sha256(payloadOf(p.env.data, p.env.aitest || []));
      sum = h == null ? "unavailable" : h === p.env.sha256 ? "ok" : "bad";
    }
  }
  const inc = cleanIncoming(p.data, p.aitest);
  const ids = (l) => new Set(l.map((x) => x.id));
  const lm = ids(S.memory),
    lt = ids(S.tasks);
  const allHere =
    inc.memory.every((m) => lm.has(m.id)) &&
    inc.tasks.every((t) => lt.has(t.id)) &&
    inc.metrics.every((m) => {
      const lmx = S.metrics.find((x) => x.id === m.id);
      return lmx && m.entries.every((e) => lmx.entries.some((x) => x.id === e.id));
    });
  const T = clone(S);
  if (!Array.isArray(T.conflicts)) T.conflicts = [];
  const rep = mergeInto(T, clone(inc));
  return {
    ...p,
    sum,
    inc,
    allHere,
    sameDevice: !!(p.env && p.env.device === S.dev),
    createdAt: p.env ? p.env.createdAt : null,
    counts: { posts: inc.posts.length, memory: inc.memory.length, tasks: inc.tasks.length, values: inc.metrics.reduce((n, m) => n + m.entries.filter((e) => !e.deleted).length, 0), aitest: inc.aitest.length },
    preview: rep,
  };
}

/* ---------- Integritätsprüfung (nur lesen) ---------- */
function integrity(T = S) {
  const out = [];
  const dup = (l, name) => {
    const seen = new Set();
    for (const x of l) {
      if (seen.has(x.id)) out.push({ sev: 2, code: "dup-id", msg: name + ": doppelte ID " + x.id });
      seen.add(x.id);
    }
  };
  dup(T.memory, "Gedächtnis");
  dup(T.tasks, "Aufgaben");
  const mids = new Set(T.memory.map((m) => m.id));
  for (const m of T.memory) {
    if (m.supersedes && !mids.has(m.supersedes)) out.push({ sev: 1, code: "orphan-prev", msg: "Gedächtnis " + m.id + ": Vorgänger fehlt" });
    if (m.supersededBy && !mids.has(m.supersededBy)) out.push({ sev: 2, code: "orphan-next", msg: "Gedächtnis " + m.id + ": Nachfolger fehlt" });
    // ab 2.38: gelöschte Einträge sind absichtlich inaktiv (Löschvermerk) – kein „ersetzt ohne Nachfolger“ (Fehlalarm bis 2.37)
    if (!m.active && !m.deleted && !m.kind && !m.supersededBy && !m.discarded) out.push({ sev: 1, code: "inactive-no-next", msg: "Gedächtnis " + m.id + ": ersetzt, aber ohne Nachfolger" });
    if (!STL[m.status]) out.push({ sev: 1, code: "bad-status", msg: "Gedächtnis " + m.id + ": unbekannter Status" });
    if (m.date && !DATE_RE.test(m.date)) out.push({ sev: 1, code: "bad-date", msg: "Gedächtnis " + m.id + ": ungültiges Datum" });
  }
  for (const t of T.tasks) if (t.due && !DATE_RE.test(t.due)) out.push({ sev: 1, code: "bad-date", msg: "Aufgabe " + t.id + ": ungültige Frist" });
  for (const m of T.metrics || [])
    for (const e of m.entries) if (!isFinite(Number(e.value))) out.push({ sev: 2, code: "bad-value", msg: "Kennzahl " + m.id + ": ungültiger Wert" });
  const oc = openConflicts(T).length;
  if (oc) out.push({ sev: 2, code: "conflicts", msg: pl(oc, "offener Datenkonflikt", "offene Datenkonflikte") });
  return out;
}
