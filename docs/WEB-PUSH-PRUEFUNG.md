# Web-Push-Benachrichtigungen – Prüfung (Auftrag 2.41 §15)

**Status ab 2.42.0 / Agent 1.7.0: vollständig vorbereitet und getestet, AUSGESCHALTET.** (Bis 2.41: nur geprüft.)

Umsetzung:
- `server/agent-push.mjs`: VAPID nach RFC 8292 mit WebCrypto, Versand ohne Nutzlast, Grenzen, Ruhezeit, Not-Aus, Aufräumen abgelaufener Abonnements.
- `sw.js`: `push` und `notificationclick` mit festem Text „Neue wichtige Meldung – bitte die App öffnen.“
- App: Knopf „Benachrichtigungen erlauben“ unter Hintergrund-Agent › Aufträge, nur sichtbar, wenn der Agent `push.bereit` meldet.
- Tests: `tests/agent-1700.spec.mjs` (Signaturprüfung, Grenzen, Not-Aus, 404/410) und `tests/ui-2420.spec.mjs`.

**Einschalten (nur mit deiner ausdrücklichen Zustimmung, kostenlos):**
1. VAPID-Schlüsselpaar erzeugen.
2. `VAPID_PRIVATE` als Worker-Secret und `VAPID_PUBLIC` als Variable setzen.
3. `PUSH_AKTIV=1` setzen.
4. Auf iPhone/iPad die App vom Home-Bildschirm öffnen und „Benachrichtigungen erlauben“ tippen.

Ob die Mitteilung auf dem Gerät erscheint, ist nur mit einem Gerätetest prüfbar.
Eine Aktivierung wäre eine neue externe Datenübermittlung und braucht deine ausdrückliche Zustimmung.

## Was Web Push leisten würde
Der Hintergrund-Agent könnte dich bei dringenden Vorgängen benachrichtigen, auch wenn die App geschlossen ist. Beispiele:
- eine Störung, die seit mehr als 6 Stunden besteht
- ein Claude-Ergebnis, das auf deine Prüfung wartet
- eine Entscheidungsvorlage mit Frist

Heute siehst du solche Vorgänge erst beim nächsten Öffnen der App. Der Agent arbeitet aber unabhängig davon.

## Technische Voraussetzungen auf dem iPhone und iPad
- iOS/iPadOS 16.4 oder neuer.
- Die App muss **über den Home-Bildschirm installiert** sein; in Safari selbst gibt es kein Web Push.
- Die Erlaubnis darf nur nach einem Fingertipp abgefragt werden, also durch einen eigenen Knopf in der App.
- Der Service Worker (`sw.js`) braucht einen `push`-Ereignis-Handler. Heute hat er keinen.
- Der Agent braucht VAPID-Schlüssel:
  - den privaten Schlüssel als Worker-Secret
  - den öffentlichen Schlüssel in der App
- Der Agent muss die Push-Adresse jedes Geräts speichern.

## Datenfluss und Datenschutz
- Push-Nachrichten laufen über den Push-Dienst des Geräteherstellers. Bei Apple ist das der Apple Push Notification Service: ein **externer Dritter**.
- Die Nachricht kann Ende-zu-Ende verschlüsselt werden (RFC 8291). Apple sieht dann nur Zeitpunkt, Größe und Gerätekennung.
- Der Text sollte trotzdem **ohne Inhalte** bleiben, zum Beispiel „1 dringender Vorgang im Hintergrund-Agenten“. Keine Titel, keine Namen, keine Beträge.
- Der Agent speichert zusätzlich die Push-Adresse jedes Geräts. Das ist ein neues personenbeziehbares Datum. Es muss beim Widerruf und beim Entkoppeln gelöscht werden.

## Kosten
- Web Push selbst ist kostenlos.
- Ein Versand ist eine ausgehende Anfrage des Workers. Bei wenigen Nachrichten am Tag liegt das weit im kostenlosen Kontingent.

## Risiken und Grenzen
- iOS kann zugestellte Nachrichten verzögern oder bündeln.
- Wird die App vom Home-Bildschirm entfernt, erlischt das Abonnement.
- Ob die Benachrichtigung tatsächlich erscheint, ist automatisiert nicht prüfbar. Dafür ist ein Gerätetest nötig, weil sich das iOS-Verhalten nicht nachbilden lässt.
- Es gibt einen weiteren Geheimschlüssel (VAPID) im Agenten.

## Empfehlung
Erst einbauen, wenn du das freigibst. Dann:
1. einen Knopf „Benachrichtigungen erlauben“ mit klarer Erklärung
2. nur inhaltsfreie Hinweise
3. höchstens 3 Nachrichten pro Tag
4. Ruhezeiten (22–7 Uhr)
5. Abschalten jederzeit, auch über den Not-Aus

Bis dahin bleibt alles wie heute: Hinweise siehst du in der App.
