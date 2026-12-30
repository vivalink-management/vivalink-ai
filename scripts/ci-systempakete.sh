#!/usr/bin/env bash
# ab 2.61: Systempakete der Browser in GitHub Actions installieren – höchstens 2 Versuche, und ein zweiter Versuch startet
# erst, wenn der erste VOLLSTÄNDIG beendet ist. Bis 2.60 beendete `timeout` nur `npx`; das von ihm über sudo gestartete
# apt-get/dpkg konnte weiterlaufen und die Paketsperre halten, sodass der zweite Versuch auf die Sperre wartete oder
# scheiterte. Jetzt: eigene Prozessgruppe, Beenden der Gruppe und aller verbliebenen apt/dpkg-Prozesse, Warten bis die
# Sperrdateien frei sind, Reparatur halbfertiger Installationen (dpkg --configure -a), erst dann der zweite Versuch.
# Zeitbudget: 2 × GRENZE (6 Min.) + Aufräumen (höchstens 2 Min.) + Browser-Download (5 Min., im Workflow) ≤ 20 Min.
# Keine Daten werden gesendet; nur Download öffentlicher Pakete. Tests: tests/ci-257.spec.mjs, tests/ci-261.spec.mjs.
set -u
GRENZE="${VL_PAKET_GRENZE:-6m}"
WARTE_PROZESSE="${VL_WARTE_PROZESSE:-60}" # Sekunden
WARTE_SPERRE="${VL_WARTE_SPERRE:-60}"     # Sekunden
SPERREN="/var/lib/dpkg/lock-frontend /var/lib/dpkg/lock /var/lib/apt/lists/lock /var/cache/apt/archives/lock"

printf 'Acquire::Retries "5";\nAcquire::http::Timeout "30";\nAcquire::https::Timeout "30";\n' | sudo tee /etc/apt/apt.conf.d/80-vl-netz >/dev/null

apt_laeuft() { pgrep -x 'apt-get|apt|dpkg|unattended-upgr' >/dev/null 2>&1; }
sperre_belegt() { sudo fuser $SPERREN >/dev/null 2>&1; }

# Beendet einen gescheiterten Versuch vollständig und wartet auf freie Paketverwaltung. Rückgabe 1, wenn das nicht gelingt.
aufraeumen() {
  local pgid="$1" i
  kill -TERM -- "-$pgid" 2>/dev/null
  sudo pkill -TERM -x apt-get 2>/dev/null; sudo pkill -TERM -x apt 2>/dev/null
  for ((i = 0; i < WARTE_PROZESSE; i++)); do apt_laeuft || break; sleep 1; done
  if apt_laeuft; then
    echo "Paketprozesse laufen nach ${WARTE_PROZESSE} s noch – werden hart beendet"
    kill -KILL -- "-$pgid" 2>/dev/null
    sudo pkill -KILL -x apt-get 2>/dev/null; sudo pkill -KILL -x apt 2>/dev/null; sudo pkill -KILL -x dpkg 2>/dev/null
    sleep 2
  fi
  for ((i = 0; i < WARTE_SPERRE; i++)); do sperre_belegt || break; sleep 1; done
  if apt_laeuft || sperre_belegt; then return 1; fi
  sudo dpkg --configure -a >/dev/null 2>&1 # halbfertige Installation des abgebrochenen Versuchs abschließen
  sudo apt-get clean
  echo "Paketverwaltung frei – vorheriger Versuch vollständig beendet"
  return 0
}

for v in 1 2; do
  # eigene Prozessgruppe (setsid), damit nach Ablauf der Zeitgrenze die ganze Gruppe beendet werden kann
  setsid timeout -k 20s "$GRENZE" npx playwright install-deps chromium webkit &
  pid=$!
  if wait "$pid"; then exit 0; fi
  echo "::warning title=Infrastruktur::Versuch $v: Systempakete der Browser nicht rechtzeitig geladen (Netz/Paketspiegel, kein Programmfehler)"
  [ "$v" = 2 ] && break
  if ! aufraeumen "$pid"; then
    echo "::error title=Infrastruktur::Paketverwaltung nach dem 1. Versuch weiterhin belegt – kein 2. Versuch, kein Programmfehler, Tests nicht gelaufen"
    exit 1
  fi
  # zweiter Versuch: offizieller Ubuntu-Spiegel statt des Anbieter-Spiegels
  for f in /etc/apt/sources.list /etc/apt/sources.list.d/ubuntu.sources; do [ -f "$f" ] && sudo sed -i 's#http://azure.archive.ubuntu.com/ubuntu#http://archive.ubuntu.com/ubuntu#g' "$f"; done
done
echo "::error title=Infrastruktur::Systempakete der Browser konnten in 2 Versuchen nicht geladen werden – kein Programmfehler, Tests nicht gelaufen"
exit 1
