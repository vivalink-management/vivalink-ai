document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const a = b.dataset.a,
    id = b.dataset.id;
  if (a === "tab") {
    tab = id;
    render();
    scrollTo(0, 0);
    if (tab === "ai" && kiTab === "chat" && chatOpen) chatScroll();
  } else if (/^(chat|ki[A-Z]|voice)/.test(a) && (await chatAction(a, id, b))) return;
  else if (a === "close") close();
  else if (a === "diagKopieren") {
    // ab 2.46: kompakter Diagnosebericht ohne private Inhalte (§26)
    const t = await diagnoseBericht(typeof AUF !== "undefined" && AUF.daten ? { ...(AUF.daten.autonomie || {}), offen: (AUF.daten.offen || []).length } : null);
    try {
      await navigator.clipboard.writeText(t);
      toast("Diagnosebericht kopiert – ohne private Inhalte.");
    } catch (e) {
      toast("Kopieren nicht möglich");
    }
  }
  else if (a === "messKopieren" && typeof messungBericht === "function") {
    try {
      await navigator.clipboard.writeText(messungBericht(typeof AUF !== "undefined" && AUF.daten ? AUF.daten.messung : null));
      toast("Messbericht kopiert – nur Zählerwerte.");
    } catch (e) {
      toast("Kopieren nicht möglich");
    }
  } else if (a === "iwKopieren" && typeof instaWocheText === "function") {
    // ab 2.60: Instagram-Wochenarbeit der eigenen KI – nur App-Daten, nichts wird veröffentlicht
    try {
      await navigator.clipboard.writeText(instaWocheText());
      toast("Wochenarbeit kopiert");
    } catch (e) {
      toast("Kopieren nicht möglich");
    }
  } else if (a === "theme") {
    themeSet(id);
    render();
  } else if (a === "newTask") taskForm();
  else if (a === "editTask") taskForm(S.tasks.find((y) => y.id === id));
  else if (a === "delTask") {
    const x = S.tasks.find((y) => y.id === taskEdit);
    if (!x) return;
    if (window._tdel !== x.id) {
      window._tdel = x.id;
      return toast("Nochmal tippen, um die Aufgabe zu löschen");
    }
    window._tdel = null;
    x.deleted = true; // Löschvermerk (für Synchronisierung), abhängige Aufgaben werden frei
    x.done = true;
    for (const y of S.tasks.filter((z) => z.after === x.id)) (y.after = ""), touch(y);
    touch(x);
    close();
    await save();
    render();
    toast("Aufgabe gelöscht");
  } else if (a === "saveTask") {
    const t = val("t-t").trim();
    if (!t) return toast("Bitte eine Aufgabe eingeben");
    const ex = taskEdit && S.tasks.find((y) => y.id === taskEdit);
    if (ex) {
      Object.assign(ex, { title: t, prio: val("t-p"), area: val("t-a"), due: val("t-d"), after: makesCycle(ex.id, val("t-after")) ? "" : val("t-after") });
      if (TASK_REP[val("t-rep")]) ex.rep = val("t-rep");
      else delete ex.rep;
      const mn = Number(val("t-min"));
      if (mn >= 5 && mn <= 2400) ex.min = Math.round(mn);
      else delete ex.min;
      touch(ex);
      close();
      await save();
      render();
      return toast("Aufgabe gespeichert");
    }
    const x = {
      id: uid(),
      title: t,
      prio: val("t-p"),
      area: val("t-a"),
      due: val("t-d"),
      after: val("t-after"),
      done: false,
      dev: S.dev,
    };
    if (TASK_REP[val("t-rep")]) x.rep = val("t-rep");
    if (Number(val("t-min")) >= 5 && Number(val("t-min")) <= 2400) x.min = Math.round(Number(val("t-min")));
    touch(x);
    S.tasks.push(x);
    close();
    await save();
    tab = "tasks";
    render();
  } else if (a === "toggle") {
    const x = S.tasks.find((y) => y.id === id);
    if (!x) return;
    x.done = !x.done;
    x.doneAt = x.done ? Date.now() : null;
    const wdh = taskRepeat(x);
    touch(x);
    await save();
    render();
    if (wdh) toast(x.done ? "Erledigt – nächste Fälligkeit am " + fmt(wdh.due) + " angelegt" : "Wieder geöffnet – noch unveränderte Folgeaufgabe entfernt");
  } else if (a === "taskMore") {
    taskLimit += 40;
    render();
  } else if (a === "doneToggle") {
    showDone = !showDone;
    render();
  } else if (a === "newMem") memForm();
  else if (a === "editMem") memForm(S.memory.find((m) => m.id === id));
  else if (a === "memChk") (mf.chk = !mf.chk), render();
  else if (a === "memOk") {
    const m = S.memory.find((x) => x.id === id);
    if (m) (m.status = "confirmed"), touch(m), await save(), render(), toast("Bestätigt");
  } else if (a === "memDel") {
    if (window._mdel !== id) return (window._mdel = id), toast("Nochmal tippen, um den Eintrag zu löschen");
    window._mdel = null;
    memDelete(id);
    await save();
    render();
    toast("Eintrag gelöscht");
  }
  else if (a === "saveMem") {
    const t = val("f-title").trim();
    if (!t) return toast("Bitte einen Titel eingeben");
    const n = {
      id: uid(),
      cat: val("f-cat"),
      art: val("f-art") || undefined,
      title: t,
      text: val("f-text"),
      status: val("f-st"),
      date: val("f-date") || today(),
      reason: val("f-re"),
      result: val("f-res"),
      private: $("#f-pv").checked,
      active: true,
      createdAt: Date.now(),
      dev: S.dev,
    };
    // ab 2.39: Ursache leerer „bestätigter“ Einträge – das Formular verlangte nur einen Titel. Ein Eintrag ohne Inhalt
    // (nur eine Überschrift wie „Operatives Ziel“) wird nicht mehr als bestätigt gespeichert.
    if (n.status === "confirmed" && typeof memIncomplete === "function" && memIncomplete(n)) return toast("Inhalt fehlt: Eine Überschrift allein kann nicht als bestätigt gespeichert werden. Trage den Inhalt ein (z. B. Zielwert und Frist).");
    if (editId) {
      const cr = val("f-cr").trim();
      if (!cr) return toast("Bitte den Grund der Änderung angeben");
      const o = S.memory.find((m) => m.id === editId);
      n.supersedes = o.id;
      n.changeReason = cr;
      o.active = false;
      o.supersededBy = n.id;
      touch(o);
    }
    if (!n.private && pw(n.title + " " + n.text + " " + n.reason + " " + n.result)) {
      n.private = true;
      toast("Personenbezogene Daten erkannt. Eintrag als vertraulich markiert.");
    }
    touch(n);
    S.memory.push(n);
    close();
    await save();
    tab = "memory";
    render();
  } else if (a === "hist") histView(id);
  else if (a === "cat") {
    mf.cat = id;
    render();
  } else if (a === "konflikte") {
    // ab 2.36: ein zentraler Bereich für Konflikte (Mehr), die Startseite verweist nur darauf
    tab = "more";
    render();
    const k = document.getElementById("konflikte");
    if (k) k.scrollIntoView({ block: "start" });
  } else if (a === "all") {
    showAll = !showAll;
    render();
  } else if (a === "mk") {
    const f = findings().find((x) => x.id === id);
    if (!f) return;
    const G = { task: "Ziele", memory: "Ziele", metric: "Marketing", meetup: "Meetup", system: "Ziele", studio: "Instagram" },
      off = f.sev >= 3 ? 3 : f.sev === 2 ? 7 : 14,
      due = new Date(Date.now() + off * 864e5).toLocaleDateString("sv-SE");
    const x = {
      id: uid(),
      title: (f.title + ": " + f.action).slice(0, 140),
      prio: f.sev >= 3 ? "hoch" : f.sev === 2 ? "mittel" : "niedrig",
      area: G[f.g] || "Ziele",
      due,
      done: false,
      dev: S.dev,
      fid: f.id,
      src: "regelmotor",
    };
    touch(x);
    S.tasks.push(x);
    await save();
    render();
    toast("Aufgabe angelegt (Frist " + fmt(due) + ")");
  } else if (a === "lsgApply") {
    // ab 2.37: vorbereitete Lösung übernehmen (nur durch dich; Rückgängig-Punkt und Aktionsprotokoll)
    const r = await lsgApply(id);
    if (!r || r.ok === false) return toast((r && r.error) || "Nicht möglich");
    LSG_LAST = { at: Date.now(), text: (r.weg ? "Erledigt: " : "Übernommen: ") + pl(r.n, "Änderung", "Änderungen") };
    await save();
    render();
    toast(LSG_LAST.text);
  } else if (a === "later" || a === "nope") {
    S.suggest = S.suggest || {};
    const f = findings().find((x) => x.id === id),
      prev = S.suggest[id];
    // „Später“ wiederholt: Abstand verdoppelt sich (7, 14, 28 Tage); „Nicht relevant“: erst wieder bei Verschärfung
    const n = prev && prev.mode === a ? Math.min((prev.n || 1) + 1, 4) : 1;
    const days = a === "later" ? 7 * 2 ** (n - 1) : 180;
    S.suggest[id] = { until: addDays(today(), days), mode: a, at: Date.now(), sev: f ? f.sev : 3, n };
    await save();
    render();
    toast(a === "later" ? `Für ${days} Tage ausgeblendet` : "Als nicht relevant markiert – erscheint nur wieder, wenn es dringender wird");
  } else if (a === "met") metSheet(id);
  else if (a === "meet") meetForm();
  else if (a === "saveMeet") {
    const prev = S.meetup || {};
    S.meetup = {
      date: val("u-d"),
      place: val("u-p").trim(),
      goal: val("u-g").trim(),
      note: val("u-n"),
      updatedAt: prev.updatedAt || 0,
      revs: prev.revs,
    };
    touch(S.meetup);
    close();
    await save();
    render();
  } else if (a === "saveVal") {
    const r = val("v-v").trim().replace(",", ".");
    if (r === "" || isNaN(r)) return toast("Bitte eine Zahl eingeben");
    const st = val("v-s"),
      d = val("v-d");
    if (st !== "old" && !d) return toast("Bitte ein Datum angeben");
    addVal(id, { date: d, value: Number(r), status: st, src: "manual", note: val("v-n").trim() });
    await save();
    metSheet(id);
    render();
  } else if (a === "saveGoal") {
    const m = S.metrics.find((x) => x.id === id);
    const g = val("v-g").trim().replace(",", ".");
    if (m.goalAt) m.goalRevs = [...(m.goalRevs || []), m.goalAt].slice(-30);
    m.goal = g;
    m.goalAt = Math.max(Date.now(), (m.goalAt || 0) + 1);
    m.updatedAt = Date.now();
    await save();
    metSheet(id);
    render();
    toast("Ziel gespeichert");
  } else if (a === "delVal") {
    const m = S.metrics.find((x) => x.id === id),
      e = m.entries.find((x) => x.id === b.dataset.v);
    e.deleted = true;
    touch(e);
    m.updatedAt = Date.now();
    await save();
    metSheet(id);
    render();
  } else if (a === "restore") {
    if (!SAFE) return;
    if (!window._rs) {
      window._rs = 1;
      toast("Nochmal tippen, um wiederherzustellen");
      return;
    }
    window._rs = 0;
    if (!(await makeUndoPoint("Vor Wiederherstellung"))) return toast("Rückgängig-Punkt nicht möglich. Nichts verändert.");
    S = clone(SAFE.data);
    migrate();
    await save();
    logEvent("info", "restore.safety", "Sicherheitskopie wiederhergestellt");
    render();
    toast("Stand vor dem Update wiederhergestellt");
  } else if (a === "tpl") {
    ai.k = id;
    ai.extra = "";
    ai.cats = [...TC[id]];
    render();
    scrollTo(0, 0);
  } else if (a === "acat") {
    const i = ai.cats.indexOf(id);
    if (i < 0) ai.cats.push(id);
    else ai.cats.splice(i, 1);
    render();
  } else if (a === "discard") {
    $("#ans").value = "";
    toast("Antwort verworfen. Es wurde nichts gespeichert.");
  } else if (a === "aiBack") {
    ai.k = null;
    render();
  } else if (a === "cpPv") {
    const t = $("#pv");
    try {
      await navigator.clipboard.writeText(t.value);
      toast("Auftrag kopiert");
    } catch (x) {
      t.select();
      toast("Markiert. Bitte manuell kopieren.");
    }
  } else if (a === "saveAns") {
    const r = val("ans").trim();
    if (!r) return toast("Bitte zuerst die Antwort einfügen");
    if (id === "confirmed" && !$("#ok").checked)
      return toast("Bitte zuerst bestätigen, dass du den Inhalt geprüft hast");
    const T = TPL.find((t) => t.k === ai.k);
    const n = {
      id: uid(),
      cat: val("s-cat"),
      title: "KI-Antwort: " + T.name + " (" + fmt(today()) + ")",
      text: r + " (Quelle: " + val("s-src") + ")",
      status: id,
      private: pw(r) !== "",
      date: today(),
      reason: "",
      result: "",
      active: true,
      createdAt: Date.now(),
      dev: S.dev,
    };
    touch(n);
    S.memory.push(n);
    await save();
    ai.k = null;
    tab = "memory";
    render();
    toast(id === "confirmed" ? "Als bestätigt übernommen" : "Als Einschätzung gespeichert");
  } else if (a === "aiTest") aiSheet();
  else if (a === "cpy") {
    const t = $("#pt" + id);
    try {
      await navigator.clipboard.writeText(t.value);
      toast("Kopiert");
    } catch (x) {
      t.select();
      toast("Markiert. Bitte manuell kopieren.");
    }
  } else if (a === "saveAi") {
    const x = {
      id: uid(),
      date: today(),
      device: val("a-dev"),
      model: val("a-mod").trim(),
      load: val("a-load"),
      ans: val("a-ans"),
      tps: val("a-tps"),
      r: RL.map((_, i) => val("a-r" + i)),
      note: val("a-note").trim(),
    };
    const l = await aiLoad();
    l.push(x);
    await aiSave(l);
    toast("Ergebnis gespeichert");
    aiSheet();
  } else if (a === "cpAi") {
    const l = await aiLoad();
    const t = l
      .map(
        (x) =>
          `${x.device} | ${x.model} | Laden ${x.load}s | Antwort ${x.ans}s | ${x.tps} Tokens/s | ` +
          RL.map((n, i) => n + " " + x.r[i]).join(", ") +
          (x.note ? " | " + x.note : ""),
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(t);
      toast("Kopiert. Füge es im Chat mit Claude ein.");
    } catch (e) {
      toast("Kopieren nicht möglich");
    }
  } else if (a === "exp") {
    const j = JSON.stringify(await makeBackup());
    try {
      await navigator.clipboard.writeText(j);
      S.lastBackup = today();
      await save();
      logEvent("info", "backup.copy", "Backup in die Zwischenablage kopiert");
      render();
      toast("Backup kopiert. Jetzt in eine gesperrte Notiz einfügen.");
    } catch (x) {
      logEvent("warn", "backup.clipboard", (x && x.name) || "Zwischenablage nicht verfügbar");
      $("#imp").value = j;
      $("#imp").select();
      toast("Text markiert. Bitte manuell kopieren und danach mit „Backup prüfen“ bestätigen.");
    }
  } else if (a === "expFile") {
    const j = JSON.stringify(await makeBackup(), null, 1);
    const name = "vivalink-backup-" + today() + ".json";
    let file = null;
    try {
      file = new File([j], name, { type: "application/json" });
    } catch (x) {}
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
      } else {
        const u = URL.createObjectURL(new Blob([j], { type: "application/json" }));
        const l = document.createElement("a");
        l.href = u;
        l.download = name;
        document.body.appendChild(l);
        l.click();
        l.remove();
        setTimeout(() => URL.revokeObjectURL(u), 4000);
      }
      S.lastBackup = today();
      await save();
      logEvent("info", "backup.file", "Backup als Datei gesichert");
      render();
      toast("Backup-Datei erstellt");
    } catch (x) {
      if (x && x.name === "AbortError") return toast("Abgebrochen. Es wurde kein Backup gespeichert.");
      logEvent("warn", "backup.file", (x && x.name) || "Datei-Export fehlgeschlagen");
      toast("Datei konnte nicht erstellt werden. Nutze „Backup kopieren“.");
    }
  } else if (a === "chkImp") {
    const r = await inspectBackup(val("imp"));
    $("#impRes").innerHTML = inspectHtml(r);
    if (r.ok && r.kind === "state" && r.sameDevice && r.sum === "ok" && r.allHere && r.createdAt) {
      const d = new Date(r.createdAt).toLocaleDateString("sv-SE");
      if (!S.lastBackup || d > S.lastBackup) {
        S.lastBackup = d;
        await save();
        logEvent("info", "backup.verified", "Backup geprüft und bestätigt");
      }
      toast("Backup geprüft und bestätigt");
    }
  } else if (a === "imp") {
    const t = val("imp"),
      r = await inspectBackup(t);
    if (!r.ok) {
      logEvent("warn", "import.invalid", r.error);
      return toast(r.error);
    }
    if (r.sum === "bad") {
      logEvent("warn", "import.checksum", "Prüfsumme falsch, Import abgelehnt");
      $("#impRes").innerHTML = inspectHtml(r);
      return toast("Backup verändert oder beschädigt. Es wurde nichts übernommen.");
    }
    PENDING = t;
    if (r.kind === "values") {
      const T = clone(S);
      const n = r.values.filter((x) => x && ingest(x.key, x.date, x.value, x.source, T)).length;
      r.preview = { added: n, updated: 0, conflicts: 0, skipped: r.values.length - n };
    }
    importSheet(r);
  } else if (a === "impGo") {
    if (!PENDING) return close();
    const res = await applyImport(PENDING);
    PENDING = null;
    close();
    if (!res.ok) return toast(res.error);
    render();
    toast(pl(res.n, "Eintrag", "Einträge") + " übernommen" + (res.conflicts ? " · " + pl(res.conflicts, "Konflikt", "Konflikte") + " zu entscheiden" : "") + (res.skipped ? " · " + res.skipped + " ungültig übersprungen" : ""));
  } else if (a === "undoImp") {
    if (!PREIMP) return;
    if (!window._ru) {
      window._ru = 1;
      return toast("Nochmal tippen, um den Stand vom " + new Date(PREIMP.at).toLocaleString("de-DE") + " wiederherzustellen");
    }
    window._ru = 0;
    S = clone(PREIMP.data);
    migrate();
    await aiSave(PREIMP.aitest || []);
    if (!(await save())) return;
    await kvPut("pre-import", null);
    PREIMP = null;
    logEvent("info", "undo.import", "Rückgängig gemacht");
    render();
    toast("Stand vor dem letzten Import wiederhergestellt");
  } else if (a === "cfx") {
    if (resolveConflict(id, b.dataset.v)) {
      await save();
      render();
      toast("Konflikt entschieden");
    }
  } else if (a.startsWith("demo") && IS_TEST && typeof demoAction === "function") demoAction(a);
  else if (a.startsWith("st")) studioAction(a, id, b);
  else if (a === "snaps") snapSheet();
  else if (a === "report") reportSheet();
  else if (a === "pakete") arbeitSheet();
  else if (a === "vorbericht") vorberichtSheet();
  else if (a === "apKopie" || a === "erKopie" || a === "vpKopie") {
    const t = document.querySelector('.ap-ergebnis[data-id="' + CSS.escape(id) + '"]');
    if (!t) return;
    try {
      await navigator.clipboard.writeText(t.value);
      toast("Kopiert");
    } catch (x) {
      t.select();
      toast("Markiert. Bitte manuell kopieren.");
    }
  } else if (a === "paketOk") {
    const r = await paketUebernehmen(id);
    if (!r || !r.ok) return toast((r && r.error) || "Nicht übernommen");
    toast("Übernommen: " + r.teile.join(", ") + " – rückgängig unter „Sicherungspunkte“");
    close();
    render();
  }
  else if (a === "wrHide") (WR_NEW = null), render();
  else if (a === "ansMem") {
    const t = val("ans");
    if (!t.trim()) return toast("Bitte zuerst die Antwort einfügen");
    const L = externalSuggestions(t, val("s-src") || "Claude/ChatGPT");
    memExtractSheet(L, "Vorschläge aus der Antwort", "Empfehlungen, Erkenntnisse und Annahmen aus der Antwort von " + (val("s-src") || "Claude/ChatGPT") + " – als Einschätzung (nicht bestätigt)");
  }
  else if (a === "monthRv" || a === "monthPrev") {
    const ym = a === "monthPrev" ? addDays(id + "-01", -1).slice(0, 7) : undefined;
    monthReviewSheet(ym);
    // Hinweis „Monatsrückblick bereit“ gilt als gesehen
    const rv = monthReview(ym);
    if (!rv.leer && a === "monthRv") (S.suggest = S.suggest || {}), (S.suggest["rv-" + rv.ym] = { until: addDays(today(), 60), mode: "nope", at: Date.now(), sev: 1, n: 1 }), await save();
  }
  else if (a === "wrCopy") {
    try {
      await navigator.clipboard.writeText(val("wr"));
      toast("Wochenbericht kopiert");
    } catch (x) {
      $("#wr").select();
      toast("Markiert. Bitte manuell kopieren.");
    }
  } else if (a === "wrSave") {
    const r = weeklyReport();
    if (S.memory.some((m) => m.active && m.title === "Wochenbericht " + fmt(r.start) + " – " + fmt(r.end))) return toast("Dieser Wochenbericht ist bereits gespeichert");
    const n = { id: uid(), cat: "Ziele", title: "Wochenbericht " + fmt(r.start) + " – " + fmt(r.end), text: r.text, status: "confirmed", date: today(), reason: "Automatisch aus den App-Daten erstellt", result: "", private: false, active: true, createdAt: Date.now(), dev: S.dev };
    touch(n);
    S.memory.push(n);
    await save();
    close();
    render();
    toast("Wochenbericht im Gedächtnis abgelegt");
  } else if (a === "ansTasks") {
    const r = parseActions(val("ans"));
    if (!r.ok) return toast(r.error);
    window._acts = r.items;
    window._prop = null;
    sheet(`<h1>Aufgaben übernehmen</h1><p class="mut">Vorschläge aus der KI-Antwort. Angehakte werden als Aufgaben angelegt. Geschäftliche Entscheidungen (Preise, Zahlungen, Werbung, Verträge) erscheinen unter „Entscheidungen für dich“.</p>${r.items
      .map(
        (it) =>
          `<label class="card" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" data-act="${it.n}" ${it.dup ? "" : "checked"} style="width:auto;margin-top:4px"><span><b>${it.n}. ${esc(it.title)}</b><span class="mut" style="display:block">${esc(it.prio)} · ${esc(it.decision ? "Entscheidung nötig" : it.area)}${it.due ? " · Frist " + fmt(it.due) : ""}${it.after ? " · nach Nr. " + it.after : ""}</span>${it.why ? `<span class="mut" style="display:block">${esc(it.why)}</span>` : ""}${it.dup ? `<span class="mut" style="display:block;color:var(--warn)">Ähnliche Aufgabe vorhanden: „${esc(it.dup)}“</span>` : ""}</span></label>`,
      )
      .join("")}<div class="row"><button class="p" data-a="ansApply">Übernehmen</button><button data-a="close">Abbrechen</button></div>`);
  } else if (a === "propOpen") {
    // ab 2.43: alle Wochenanalysen zusammengeführt (neu / wiederholt / nicht mehr vorgeschlagen)
    const pr = id === "__alle" && typeof proposalsMerged === "function" ? proposalsMerged() : proposalsDeduped().find((x) => x.id === id);
    if (!pr) return toast("Vorschlag nicht mehr vorhanden");
    window._acts = pr.items;
    window._prop = pr.id;
    window._propIds = pr.ids || [pr.id];
    const dt = (t) => new Date(t).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
    const status = (it) => (it.neu ? "neu" : it.veraltet ? "nicht mehr vorgeschlagen (zuletzt " + dt(it.neuste) + ")" : it.mal > 1 ? (it.mal >= 3 ? "zum " + it.mal + ". Mal vorgeschlagen (seit " + dt(it.seit) + ") – bitte entscheiden statt vertagen" : "wiederholt seit " + dt(it.seit)) : "");
    const zeile = (it, an) => `<label class="card" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" data-act="${it.n}" ${an ? "checked" : ""} style="width:auto;margin-top:4px"><span><b>${esc(it.title)}</b><span class="mut" style="display:block">${esc(it.prio)} · ${esc(it.decision ? "Entscheidung nötig" : it.area)}${it.due ? " · Frist " + fmt(it.due) : ""}${it.abh ? " · " + esc(it.abh) : ""}${status(it) ? " · " + esc(status(it)) : ""}</span>${it.why ? `<span class="mut" style="display:block">${esc(it.why)}</span>` : ""}</span></label>`;
    const liste = (id2, t, L, f) => (L && L.length ? `<details class="card" id="${id2}"><summary><b>${t} (${L.length})</b></summary>${L.map((it) => `<div class="mut">• ${esc(it.title)}${f ? " – " + esc(f(it)) : ""}</div>`).join("")}</details>` : "");
    const A = pr.aktiv || pr.items,
      W = pr.weitere || [];
    sheet(`<h1>KI-Vorschläge</h1><p class="mut">Aus ${pr.quellen && pr.quellen.length > 1 ? pr.quellen.length + " geplanten Wochenanalysen zusammengeführt" : "der geplanten Wochenanalyse"} (Einschätzung), nach Wert geordnet. Angehakte werden als Aufgaben angelegt; geschäftliche Entscheidungen erscheinen gesondert. „Verwerfen“ entfernt alle aufgeführten Vorschläge.</p><div id="propAktiv">${A.map((it) => zeile(it, true)).join("")}</div>${W.length ? `<details class="card" id="propWeitere"><summary><b>Weitere Vorschläge (${W.length})</b></summary>${W.map((it) => zeile(it, false)).join("")}</details>` : ""}${liste("propZugeordnet", "Schon als Aufgabe vorhanden – zugeordnet", pr.zugeordnet, (it) => "„" + it.dup + "“")}${liste("propErledigt", "Schon erledigt", pr.erledigt, (it) => "„" + it.erledigt + "“")}${liste("propArchiv", "Nicht mehr vorgeschlagen – archiviert", pr.archiviert, (it) => "zuletzt " + dt(it.neuste))}<div class="row"><button class="p" data-a="ansApply">Übernehmen</button><button data-a="propDrop">Verwerfen</button><button data-a="close">Später</button></div>`);
  } else if (a === "propDrop") {
    PROPOSALS = PROPOSALS.filter((x) => !(window._propIds || [window._prop]).includes(x.id));
    await kvPut("proposals", PROPOSALS);
    close();
    render();
    toast("Vorschläge verworfen");
  } else if (a === "ansApply") {
    const chosen = [...document.querySelectorAll("[data-act]")].filter((e) => e.checked).map((e) => +e.dataset.act);
    if (!chosen.length) return toast("Nichts ausgewählt");
    const r = await act("ai.tasks", "gruender", () => {
      const made = applyActions(window._acts || [], chosen);
      return { ok: true, made, detail: pl(made.length, "Aufgabe", "Aufgaben") + " aus KI-Antwort" };
    });
    if (window._prop) {
      PROPOSALS = PROPOSALS.filter((x) => !(window._propIds || [window._prop]).includes(x.id));
      await kvPut("proposals", PROPOSALS);
      window._prop = null;
    }
    await save();
    close();
    tab = "tasks";
    render();
    toast(pl(r.made.length, "Aufgabe", "Aufgaben") + " angelegt");
  } else if (a === "sync" || a.startsWith("sy")) syncAction(a);
  else if (a === "auto" || a.startsWith("au")) autonomyAction(a, id);
  else if (a === "kpi" || a.startsWith("kp")) kpiAction(a);
  else if (a === "agent" || a.startsWith("ag")) agentAction(a, id, b);
  else if (a === "fin" || a.startsWith("fin")) finAction(a, id, b);
  else if (a === "dec" || a.startsWith("dec")) decAction(a, id, b);
  else if (a === "lage" || a === "lageGo") lageAction(a, id);
  else if (a === "lern") sheet(`<h1>Lernstand</h1>${lernstandHtml()}<button data-a="close">Schließen</button>`);
  else if (/^(mab|bel)/.test(a)) monatAction(a, id);
  else if (/^dat/.test(a)) datenAction(a, id);
  else if (a === "wp" || a === "wpWoche" || a === "wpKapSave") wpAction(a, id);
  else if (a === "mail" || a.startsWith("mail")) mailAction(a);
  else if (a === "msr") {
    const x = await act("measure.start", "gruender", () => startMeasure(id, Number(b.dataset.v)));
    if (!x || x.ok === false) return toast((x && x.error) || "Befund nicht mehr aktuell");
    await save();
    render();
    toast("Maßnahme freigegeben · Prüfung am " + fmt(x.measure.checkAt) + (x.measure.postId ? " · Instagram-Entwurf in Insta" : ""));
  } else if (a === "msrOut") {
    if (finishMeasure(id, b.dataset.v)) {
      await save();
      render();
      toast("Ergebnis festgehalten (im Gedächtnis als Einschätzung)");
    }
  } else if (a === "allMet") {
    showAllMet = !showAllMet;
    render();
  }
  else if (a === "snapRestore") snapRestore(id);
  else if (a === "diag") diagSheet();
  else if (a === "dsVergleich") {
    close();
    tab = "home";
    render();
    scrollTo(0, 0);
    if (!dsVergleich()) toast("Titel der Startseite nicht gefunden – Vergleich nicht möglich.");
  } else if (a === "dsTiefer") {
    // Probe G (nur Anzeige, nicht gespeichert): Inhalt tiefer, um die Lage unter der Statusleiste als Ursache zu prüfen
    document.documentElement.classList.toggle("ds-tiefer");
    render();
    scrollTo(0, 0);
    dsVergleich();
  } else if (a === "dsEnde") document.documentElement.classList.remove("ds-tiefer"), render();
  else if (a === "cpDiag") {
    const t = $("#diagTxt");
    try {
      await navigator.clipboard.writeText(t.value);
      toast("Diagnosebericht kopiert");
    } catch (x) {
      t.select();
      toast("Markiert. Bitte manuell kopieren.");
    }
  } else if (a === "clrLog") {
    LOG = [];
    await kvPut("log", LOG);
    diagSheet();
    toast("Protokoll geleert");
  }
});
// ab 2.36: Zeilen mit role="button" (Heute zu tun) auch per Tastatur bedienbar
document.addEventListener("keydown", (e) => {
  const t = e.target;
  if ((e.key === "Enter" || e.key === " ") && t && t.getAttribute && t.getAttribute("role") === "button" && t.dataset && t.dataset.a) {
    e.preventDefault();
    t.click();
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "a-x") {
    ai.extra = e.target.value;
    gen();
  }
  if (e.target.id === "pv") chk();
  if (e.target.id === "q") {
    mf.q = e.target.value;
    $("#list").innerHTML = memList();
  }
  if (e.target.id === "ac") {
    S.accent = e.target.value;
    document.documentElement.style.setProperty("--ac", S.accent);
    save();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "a-m") {
    ai.compact = e.target.value === "k";
    gen();
  }
  if (e.target.id === "a-t") {
    ai.tasks = e.target.checked;
    gen();
  }
  if (e.target.id === "a-p") {
    ai.priv = e.target.checked;
    gen();
  }
  if (e.target.id === "hist") {
    mf.hist = e.target.checked;
    $("#list").innerHTML = memList();
  }
});


/* Start: Daten laden, vor jedem Datenversions-Update eine geprüfte Sicherheitskopie anlegen, migrieren. */
(async () => {
  await loadLog();
  await loadActions();
  await loadProposals();
  await loadAutoState();
  await loadKpiState();
  await loadSyncState();
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {}
  let raw = await load();
  // Beschädigte Gerätedaten: Original aufbewahren, reparieren oder letzten intakten Sicherungspunkt verwenden
  const health = checkState(raw);
  if (health.bad || health.junk) {
    await kvPut("corrupt-last", { at: Date.now(), raw });
    if (health.bad) {
      let restored = null;
      for (const d of (await kvGet("snaps")) || []) {
        const s = await kvGet("snap-" + d);
        if (s && s.data && !checkState(s.data).bad) {
          raw = repairState(clone(s.data));
          restored = d;
          break;
        }
      }
      if (!restored) raw = null;
      logEvent("error", "storage.corrupt", restored ? "Daten beschädigt – Sicherungspunkt " + restored + " verwendet" : "Daten beschädigt – kein Sicherungspunkt");
      setTimeout(() => toast(restored ? "Gespeicherte Daten waren beschädigt. Stand vom " + fmt(restored) + " wiederhergestellt (Original aufbewahrt)." : "Gespeicherte Daten waren beschädigt und wurden aufbewahrt. Bitte Diagnose öffnen."), 900);
    } else {
      raw = repairState(raw);
      logEvent("warn", "storage.repair", health.junk + " beschädigte Einträge entfernt");
      setTimeout(() => toast(health.junk + " beschädigte Einträge entfernt (Original aufbewahrt)"), 900);
    }
    if (raw) await kvPut("state", raw);
  }
  const from = raw ? raw.v || 1 : SCHEMA;
  if (raw && from < SCHEMA) {
    const key = "safety-v" + from;
    if (!(await kvGet(key))) {
      const ok = await kvPut(key, { at: Date.now(), from, to: SCHEMA, data: raw });
      const chk = ok && (await kvGet(key));
      if (!chk || JSON.stringify(chk.data) !== JSON.stringify(raw)) {
        logEvent("error", "migration.safety", "Sicherheitskopie nicht bestätigt");
        setTimeout(() => toast("Achtung: Sicherheitskopie nicht bestätigt. Bitte jetzt ein Backup kopieren."), 800);
      }
    }
    logEvent("info", "migration", "Datenversion " + from + " → " + SCHEMA);
  }
  for (let v = SCHEMA - 1; v >= 1 && !SAFE; v--) SAFE = await kvGet("safety-v" + v);
  PREIMP = await kvGet("pre-import");
  S = raw || { v: SCHEMA, dev: uid(), memory: [], tasks: [], accent: "", lastBackup: "" };
  let ch = migrate();
  if (detectForks(S)) ch = true;
  // Autonomie-Zyklus: Entwürfe aus bestätigten Fakten, Freigaben nur mit Berechtigung, Bericht unter „Mehr › Autonomie“
  try {
    const cyc = await runCycle("start");
    const n = (k) => (cyc.steps.find((s) => s.k === k) || {}).n || 0;
    if (n("entwuerfe")) (ch = true), logEvent("info", "studio.auto", pl(n("entwuerfe"), "Entwurf", "Entwürfe") + " automatisch erstellt");
    if (n("freigaben")) ch = true;
  } catch (e) {
    logEvent("error", "cycle", (e && e.message) || "Zyklus fehlgeschlagen");
  }
  await weeklyAutoMark().catch(() => {}); // Wochenbericht einmal je Woche oben auf der Startseite
  if (typeof instaKiLaden === "function") await instaKiLaden().catch(() => {});
  if (ch) await save();
  await autoSnapshot();
  LASTSNAP = ((await kvGet("snaps")) || [])[0] || null;
  try {
    render();
  } catch (e) {
    // Notfallansicht: Daten bleiben unberührt; Wiederherstellung und Diagnose bleiben erreichbar
    logEvent("error", "render", (e && e.message) || "Anzeige fehlgeschlagen");
    $("#app").innerHTML = '<h1>Vivalink Management AI</h1><div class="card rec bad">Die Ansicht konnte nicht angezeigt werden. Deine Daten sind gespeichert.</div><div class="row"><button class="p" data-a="snaps">Sicherungspunkt wiederherstellen</button><button data-a="diag">Diagnose</button></div>';
  }
  if (typeof repairLoad === "function") await repairLoad();
  syncSoon(1500);
  if (SYNC_STATE && typeof syncSelfTest === "function") setTimeout(syncSelfTest, 5000); // Gerätegrenzen früh erkennen (Fehler → Protokoll → Störungsmeldung)
  window.VL_READY = true; // Start vollständig abgeschlossen (für Tests und Diagnose)
  // ab 2.59: Fehlerlage der automatischen Prüfläufe (höchstens alle 2 Stunden, nur veröffentlichte App), danach neu anzeigen
  if (typeof ciAktualisieren === "function") setTimeout(() => ciAktualisieren().then((l) => l && l.fehler && l.fehler.length && typeof render === "function" && render()).catch(() => {}), 3000);
  // ab 2.62: Instagram-Bedarf – die eigene KI schreibt Entwürfe für freie Termine im Hintergrund (höchstens einmal täglich)
  if (typeof ablAktualisieren === "function") setTimeout(() => ablAktualisieren().catch(() => {}), 9000); // ab 2.62: Ablösungsnachweis der Claude-Aufgaben (nach CI-Abruf)
  if (typeof instaKiHintergrund === "function") setTimeout(() => instaKiHintergrund().then((m) => m.length && $("#sheet").hidden && render()).catch(() => {}), 4000);
  const startMs = typeof performance !== "undefined" && performance.now ? performance.now() : NaN;
  setTimeout(() => typeof updateSelfCheck === "function" && updateSelfCheck(startMs), 8000); // nach dem Start, ohne ihn zu verzögern
  // Wieder geöffnet (App lag im Hintergrund): Zyklus höchstens alle 6 Stunden erneut
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible") return;
    const last = await kvGet("cycle-last");
    if (last && Date.now() - last.at < 6 * 3600e3) return;
    try {
      await runCycle("wieder geöffnet");
      await save();
      await weeklyAutoMark();
      if ($("#sheet").hidden) render();
    } catch (e) {
      logEvent("error", "cycle", (e && e.message) || "Zyklus fehlgeschlagen");
    }
  });
  if ("serviceWorker" in navigator) {
    /* Neue Version erst nach vollständigem Laden übernehmen (sw.js wartet auf „vl-aktivieren“): Eine Aktivierung mitten im
       Laden ließ WebKit die restlichen Skripte dauerhaft anhalten. Die laufende Seite bleibt bis zum nächsten Öffnen bei
       ihren Dateien; die neue Version liefert danach direkt aus. */
    const aktivieren = (w) => {
      if (!w || !navigator.serviceWorker.controller) return;
      const los = () => w.state === "installed" && w.postMessage("vl-aktivieren");
      if (document.readyState === "complete") los();
      else addEventListener("load", los, { once: true });
    };
    const beobachten = (w) => w && w.addEventListener("statechange", () => w.state === "installed" && aktivieren(w));
    navigator.serviceWorker
      .register("sw.js")
      .then((reg) => {
        aktivieren(reg.waiting);
        beobachten(reg.installing);
        reg.addEventListener("updatefound", () => beobachten(reg.installing));
      })
      .catch((e) => logEvent("warn", "sw.register", (e && e.message) || "Registrierung fehlgeschlagen"));
  }
})();
