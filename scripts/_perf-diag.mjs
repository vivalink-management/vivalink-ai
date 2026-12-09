// TEMPORÄR: misst in WebKit/Chromium die Kosten des Neuaufbaus je Ansicht mit einzelnen abgeschalteten Gestaltungsmerkmalen.
import { webkit, chromium, devices } from "playwright";
import { spawn } from "node:child_process";
const srv = spawn(process.execPath, ["tests/server.mjs"], { env: { ...process.env, PORT: "4199" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));
const V = {
  basis: "",
  ohneSvg: "svg{display:none!important}",
  einfacheSchrift: "*{font-family:sans-serif!important;font-weight:400!important}",
  ohneSchatten: "*{box-shadow:none!important}",
  ohneVerlauf: "body,.hero,.bar span{background-image:none!important}",
  ohneRadius: "*{border-radius:0!important}",
  ohneAlles: "svg{display:none!important}*{box-shadow:none!important;border-radius:0!important;font-family:sans-serif!important}body,.hero{background-image:none!important}",
};
for (const [name, B] of [["webkit", webkit], ["chromium", chromium]]) {
  let b;
  try {
    b = await B.launch();
  } catch (e) {
    console.log("PERF " + name + " nicht verfügbar");
    continue;
  }
  for (const [v, css] of Object.entries(V)) {
    const ctx = await b.newContext({ ...devices["iPhone 13"], ...(name === "chromium" ? { isMobile: false, hasTouch: false } : {}) });
    const p = await ctx.newPage();
    await p.goto("http://127.0.0.1:4199/");
    await p.waitForFunction(() => typeof S !== "undefined" && S && Array.isArray(S.tasks));
    await p.evaluate(async (css) => {
      const st = document.createElement("style");
      st.textContent = css;
      document.head.appendChild(st);
      for (let i = 0; i < 12; i++) S.tasks.push({ id: "p" + i, title: "Aufgabe " + i, prio: "mittel", area: "App", due: today(), done: i % 3 === 0, doneAt: Date.now(), updatedAt: 1 });
    }, css);
    const res = {};
    for (const t of ["home", "tasks", "more"]) {
      res[t] = await p.evaluate(async (t) => {
        tab = t;
        const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        await raf();
        const s = performance.now();
        for (let i = 0; i < 15; i++) {
          render();
          document.body.offsetHeight;
          await raf();
        }
        return Math.round((performance.now() - s) / 15);
      }, t);
    }
    // Klick über Playwright (wie in Tests)
    const s = Date.now();
    for (let i = 0; i < 6; i++) for (const t of ["home", "more"]) await p.click(`nav button[data-id="${t}"]`);
    res.klicks12 = Date.now() - s;
    console.log(`PERF ${name} ${v}: ${JSON.stringify(res)}`);
    await ctx.close();
  }
  await b.close();
}
srv.kill();
