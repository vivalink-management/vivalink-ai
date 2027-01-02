/* Service Worker: lädt zuerst aus dem Netz (immer aktuelle Version), offline aus dem Speicher.
   Alle Netzabrufe umgehen den Browser-Zwischenspeicher (GitHub Pages erlaubt bis zu 10 Minuten),
   damit nach einem Update nie alte und neue Dateien gemischt oder veraltet offline gespeichert werden. */
const VERSION = "2.62.0";
const CH = "vivalink-"; // Test-Build: "vivalink-test-"
const C = CH + VERSION;
// Nur eigene, veraltete Offline-Speicher löschen. Die echte App und die Testversion berühren sich nie.
const own = (k) => k !== C && k.startsWith(CH) && (CH !== "vivalink-" || !k.startsWith("vivalink-test-"));
const F = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icon-180.png",
  "icon-512.png",
  "icon-167.png",
  "icon-192.png",
  "icon-maskable-512.png",
  "favicon.png",
  "brand/vivalink-logo.png",
  "brand/vivalink-logo-weiss.png",
  "brand/vivalink-symbol.png",
  "brand/vivalink-symbol-weiss.png",
  "brand/nunito-latin-400-normal.woff2",
  "brand/nunito-latin-700-normal.woff2",
  "brand/nunito-latin-800-normal.woff2",
  "js/config.js",
  "js/core.js",
  "js/data.js",
  "js/metrics.js",
  "js/quality.js",
  "js/actions.js",
  "js/rules.js",
  "js/studio.js",
  "js/advice.js",
  "js/analyse.js",
  "js/fortschritt.js",
  "js/manage.js",
  "js/render.js",
  "js/prompts.js",
  "js/aitest.js",
  "js/icons.js",
  "js/views.js",
  "js/studio-view.js",
  "js/insta-woche.js",
  "js/insta-ki.js",
  "js/abloesung.js",
  "js/diag.js",
  "js/ci.js",
  "js/sync.js",
  "js/autonomy.js",
  "js/kpi.js",
  "js/finance.js",
  "js/decide.js",
  "js/lage.js",
  "js/monat.js",
  "js/woche.js",
  "js/playbook.js",
  "js/profile.js",
  "js/kontext.js",
  "js/faehig.js",
  "js/lauf.js",
  "js/assistant.js",
  "js/memory.js",
  "js/insights.js",
  "js/ursachen.js",
  "js/loesung.js",
  "js/arbeit.js",
  "js/ergebnisse.js",
  "js/strategie.js",
  "js/incident.js",
  "js/agent.js",
  "js/auftraege.js",
  "js/uebersicht.js",
  "js/daten.js",
  "js/chat.js",
  "js/voice.js",
  "js/maildraft.js",
  "js/app.js",
];
self.addEventListener("install", (e) => {
  // Unvollständige Installation (z. B. Verbindung weg): halb gefüllten Speicher entfernen, alte Version bleibt aktiv
  e.waitUntil(
    caches
      .open(C)
      .then((c) => c.addAll(F.map((u) => new Request(u, { cache: "reload" }))))
      .catch((err) => caches.delete(C).then(() => Promise.reject(err))),
  );
  /* Kein sofortiges skipWaiting mehr: Der Browser prüft bei jedem Öffnen auf eine neue Version und installiert sie, während
     die Seite noch lädt. Mit sofortigem Übernehmen begann die Aktivierung mitten im Laden; in WebKit (iPhone/iPad) hielt der
     Browser die restlichen Skripte dann dauerhaft an (CI 03.12.2026: 21 von 32 Skripten geladen, Service Worker „activating“,
     trotz 3-s-Grenze). Die neue Version wartet deshalb, bis die App vollständig gestartet ist und „vl-aktivieren“ sendet
     (js/app.js). Ohne bisherigen Service Worker (Erstinstallation) aktiviert der Browser sofort. */
});
self.addEventListener("message", (e) => {
  if (e.data === "vl-aktivieren") self.skipWaiting();
});
/* Aktivierung nie blockieren: Solange ein Service Worker „activating“ ist, hält der Browser alle Anfragen der Seite an.
   In WebKit (Safari auf iPhone und iPad) hing das Aufräumen bzw. die Übernahme (clients.claim) gelegentlich, während die
   Seite gerade lud – die App blieb dann beim Start stehen (CI 03.12.2026, Zustand „activating“, Seite „loading“).
   Deshalb höchstens 3 s warten; das Aufräumen läuft danach weiter bzw. wird bei der nächsten Anfrage nachgeholt. */
const AKT_MAX = 3000;
// Nur ältere eigene Speicher (bzw. ohne Versionsnummer): Beim Nachholen nach einem Neustart darf der Speicher einer bereits
// installierten, noch wartenden neueren Version nicht gelöscht werden. Bei der Aktivierung wird alles Fremde entfernt (Rückbau).
const ver = (k) => (/(\d+)\.(\d+)\.(\d+)$/.exec(k) || []).slice(1).map(Number);
const aelter = (k) => {
  const a = ver(k),
    b = ver(C);
  if (a.length !== 3 || b.length !== 3) return true;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
};
const aufraeumen = (nurAeltere) => caches.keys().then((k) => Promise.all(k.filter((x) => own(x) && (!nurAeltere || aelter(x))).map((x) => caches.delete(x))));
let aufgeraeumt = null;
self.addEventListener("activate", (e) => {
  aufgeraeumt = aufraeumen()
    .then(() => self.clients.claim())
    .catch(() => {});
  e.waitUntil(Promise.race([aufgeraeumt, new Promise((r) => setTimeout(r, AKT_MAX))]));
});
const fresh = (req) => {
  try {
    return new Request(req, { cache: "no-cache" });
  } catch (e) {
    return req;
  }
};
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (!aufgeraeumt) e.waitUntil((aufgeraeumt = aufraeumen(true).catch(() => {}))); // nach Neustart des Service Workers nachholen
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(fresh(req))
      .then((r) => {
        if (r.ok && r.type === "basic") {
          const c = r.clone();
          e.waitUntil(caches.open(C).then((x) => x.put(req, c)));
        }
        return r;
      })
      .catch(() =>
        caches
          .match(req, { ignoreSearch: true })
          .then((r) => r || (req.mode === "navigate" ? caches.match("index.html") : undefined))
          .then((r) => r || new Response("Offline", { status: 503, statusText: "Offline" })),
      ),
  );
});
/* ab 2.42.0: Benachrichtigungen des Hintergrund-Agenten (vorbereitet; nur aktiv, wenn der Gründer sie freigibt und das Gerät
   zustimmt). Nachrichten haben bewusst keinen Inhalt – angezeigt wird nur ein allgemeiner Text, Details erst in der App. */
self.addEventListener("push", (e) => {
  e.waitUntil(self.registration.showNotification("Vivalink Management", { body: "Neue wichtige Meldung – bitte die App öffnen.", tag: "vl-agent", icon: "icon-192.png" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((L) => {
      const w = L.find((x) => "focus" in x);
      return w ? w.focus() : self.clients.openWindow("./");
    }),
  );
});
