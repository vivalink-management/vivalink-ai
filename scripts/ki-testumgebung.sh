#!/usr/bin/env bash
# Isolierte Testumgebung für KI-Vorschläge (ab 2.48) – NUR im Ablauf .github/workflows/ki-korrektur.yml, in Aufträgen
# OHNE Rechte (permissions: {}, kein OIDC-Nachweis, kein Token in der Umgebung). Läuft als runner, BEVOR irgendein
# vorgeschlagener Code ausgeführt wird; danach läuft vorgeschlagener Code nur noch als Benutzer „kitest“:
#   - eigener Benutzer ohne sudo und ohne Zusatzgruppen (insbesondere nicht „docker“ = Root-Zugang)
#   - eigenes Verzeichnis /srv/ki-test (Kopie des anonym geklonten Stands); Ergebnisse nur nach /srv/ki-aus
#   - kein Netz nach außen und keine Namensauflösung (iptables nach Benutzerkennung; nur 127.0.0.1 für den Testserver)
#   - Heimverzeichnis des runner (Arbeitsverzeichnis, Ablaufdateien wie GITHUB_OUTPUT/GITHUB_ENV) für kitest unlesbar
# Geprüft wird das bei jedem Pull Request, der den Ablauf ändert, durch scripts/ki-isolationspruefung.mjs.
set -euo pipefail
ZIEL=/srv/ki-test
export PLAYWRIGHT_BROWSERS_PATH=/opt/ki-pw

# 1. Abhängigkeiten (aus package-lock.json, wie tests.yml) und Chromium – noch ohne vorgeschlagenen Code
npm ci --no-audit --no-fund
printf 'Acquire::Retries "5";\nAcquire::http::Timeout "30";\nAcquire::https::Timeout "30";\n' | sudo tee /etc/apt/apt.conf.d/80-vl-netz >/dev/null
sudo install -d -o "$(id -u)" -m 755 "$PLAYWRIGHT_BROWSERS_PATH"
npx playwright install --with-deps chromium

# 2. Testbenutzer ohne Rechte
sudo useradd --create-home --home-dir /home/kitest --shell /usr/sbin/nologin --user-group kitest
sudo install -d -m 755 /srv/ki-ein
sudo install -d -o kitest -g kitest -m 755 "$ZIEL" /srv/ki-aus
sudo cp -a . "$ZIEL/"
sudo chown -R kitest:kitest "$ZIEL"
sudo chmod -R a+rX "$PLAYWRIGHT_BROWSERS_PATH"

# 3. Netz: für kitest nur die Schnittstelle lo, dort keine Namensauflösung (Port 53)
for t in iptables ip6tables; do
  sudo "$t" -I OUTPUT -m owner --uid-owner kitest ! -o lo -j REJECT
  sudo "$t" -I OUTPUT -m owner --uid-owner kitest -p udp --dport 53 -j REJECT
  sudo "$t" -I OUTPUT -m owner --uid-owner kitest -p tcp --dport 53 -j REJECT
done

# 4. Heimverzeichnis des runner abschotten
sudo chmod 700 "$HOME"

# Kontrolle (bricht ab, wenn etwas nicht stimmt)
test "$(id -Gn kitest)" = "kitest"
sudo -l -U kitest 2>&1 | grep -q "not allowed"
echo "Isolierte Testumgebung bereit: Benutzer kitest (keine Gruppen, kein sudo, kein Netz nach außen), Verzeichnis $ZIEL"
