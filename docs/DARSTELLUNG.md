# Ursachenanalyse „Titel unscharf“ (2.39.0)

## Geprüft im Code (statisch)

| Mögliche Ursache | Befund |
|---|---|
| Transformation, Filter, `backdrop-filter`, `will-change`, Animation am Titel oder seinen Eltern | keine (`.hdr`, `main`, `#app`, `body`) |
| Halbtransparenz (`opacity < 1`) | keine |
| feste/haftende Position (`fixed`/`sticky`) am Titel | nein; nur der Streifen für den sicheren Bereich (`body::before`) ist fest – der Titel liegt nicht darin |
| Schriftgröße/Zeilenhöhe in Bruchteilen | nein: 17 px / 22 px, Unterzeile 13 px / 18 px, Kopf genau 40 px |
| automatisches Vergrößern von iOS (Eingabefelder < 16 px) | nein, Eingabefelder 16 px |
| `viewport` | `width=device-width, initial-scale=1, viewport-fit=cover` – korrekt |
| Schriftglättung | `-webkit-font-smoothing: antialiased` wirkt auf iOS nicht (nur macOS) |

## Gemessen im Browser (Chromium, iPhone- und iPad-Größe)

Gemessen wurden Lage des Titels, Seitenzoom und Grafikebenen:

| Gerät | Lage des Titels | Seitenzoom | Grafikebenen |
|---|---|---|---|
| iPhone | ganzzahlig (x 66, y 16) | 1 | keine |
| iPad | ganzzahlig (x 119, y 16) | 1 | keine |

Messbare Ursachen gibt es in der Browserumgebung also nicht.

## Was nur auf dem echten iPhone messbar ist

Im Testsystem gibt es kein echtes iOS-WebKit, keinen Home-Bildschirm-Modus und keinen Anzeigezoom. Deshalb gibt es
ab 2.39 **Mehr › Diagnose › Darstellung prüfen**. Diese Prüfung misst auf dem Gerät:

- Gerätegröße und Skalierung. Daraus erkennt sie den **Anzeigezoom von iOS** („Vergrößert“): Das Bild wird dann nicht in
  ganzen Bildpunkten dargestellt, und alles wirkt weich.
- den Seitenzoom (`visualViewport.scale`)
- Home-Bildschirm-App oder Browser
- den sicheren Bereich oben
- die genaue Lage des Titels in Bruchteilen von Bildpunkten
- alle Eltern-Elemente mit eigener Grafikebene

Daraus ergibt sich ein Befund mit Abhilfe. Dazu kommen vier Vergleichszeilen:

- A wie jetzt
- B mit Stärke 700
- C mit eigener Grafikebene
- D mit Standard-Glättung

Die Werte stehen im kopierbaren Diagnosebericht (ohne Inhalte).

**Bewusst keine weitere vermutete Korrektur:** Erst der Befund vom Gerät entscheidet, ob Code geändert wird. Mögliche
Fälle:

- Ist der Anzeigezoom von iOS aktiv, liegt die Abhilfe in den iOS-Einstellungen, nicht in der App.
- Zeigt die Messung Bruchteile oder eine Grafikebene, wird gezielt dort korrigiert.
- Wirkt nur der fette Titel weich, entscheidet der Vergleich B, ob eine geringere Stärke hilft.

## 2.40: Ursache der Meldung „Titel nicht gefunden“ und Vergleich im echten Zusammenhang

Gerätebericht des Gründers:

- 393×852 Punkte, Skalierung 3, Home-Bildschirm-App, Zoom 1
- Meldung „Titel nicht gefunden“
- trotzdem „keine Ursache“ gemeldet
- Vergleichszeilen A–D wirkten scharf

**Ursache des Messfehlers (im Code nachgewiesen):**

- Die Diagnose öffnet sich aus „Mehr“. Dort ist die Startseite nicht aufgebaut, der Titel `#app .hdr h1` existiert also
  nicht.
- Die Prüfung meldete trotzdem „keine technische Ursache“. Damit war sie eine Erfolgsmeldung ohne Messung.
- Die Vergleichszeilen lagen im Diagnosefenster, also in einer eigenen Ebene. Dass sie scharf wirkten, beweist deshalb
  nichts über den Titel.

**Korrektur:**

- Fehlt der Titel, baut die Diagnose die Startseite kurz auf, misst den echten Titel und stellt die vorherige Ansicht
  wieder her.
- Bericht: „Gemessen: ja, Startseite (für die Messung kurz dargestellt, nicht gescrollt)“.
- Wird der Titel trotzdem nicht gefunden, lautet der Befund „Messung nicht möglich … keine Aussage über die Ursache“.
  Eine Erfolgsmeldung gibt es nur mit Messung.
- Zusätzlich gemessen werden:
  - Schriftglättung, `text-rendering`, Textschatten, Kontur und `font-synthesis`
  - Überlagerung (`elementFromPoint` über der Titelmitte)
  - weitere Ebenen-Auslöser: Mischmodus, Beschnitt, Maske, Text-Hintergrund, `contain`
- Neu: **„Vergleich auf der Startseite“**. Fünf Zeilen (A wie Titel, B 700, C eigene Ebene, D Standard-Glättung,
  E 600) stehen direkt unter dem echten Titel, in derselben Ebene und im selben Fluss. Erst dieser Vergleich sagt etwas
  aus. „Vergleich beenden“ entfernt sie wieder; Einstellungen ändern sich nicht.

**Keine vermutete Korrektur am Titel:** Eine Ursache ist im Browser weiterhin nicht messbar (Chromium in iPhone- und
iPad-Größe: ganzzahlige Lage, keine Ebene, keine Überlagerung). Der Gründer prüft auf dem Gerät mit dem neuen
Vergleich, ob Zeile A so weich wirkt wie der Titel und ob B, D oder E schärfer sind. Daraus folgt die gezielte Änderung.

## 2.44: „Vivalink Management AI“, „Aufgaben“ und „Neu“ unscharf

Gemeinsam ist den drei Stellen nur die **Lage**: Sie stehen jeweils als oberstes Element direkt unter der Statusleiste
(Startseite bzw. Aufgaben). Schrift, Gewicht und Elementart unterscheiden sich (Titel 800, Seitentitel 800/22 px,
Knopf 700 auf Farbfläche).

Statisch erneut geprüft (Kopf, `.pghead`, `main`, `#app`, `body`): keine Transformation, kein Filter oder
Hintergrundfilter, keine Transparenz, kein `will-change`, keine feste oder haftende Position am Element. Fest sind nur der
Randstreifen oben (`body::before`, seit 2.43, deckend, Ebene 10 – liegt über, nicht unter dem Inhalt) und die untere
Leiste. Im Browser (Chromium, iPhone- und iPad-Größe) ist keine Ursache messbar; das ist kein Beweis für das Gerät.

**Hypothese (nicht bewiesen):** iOS zeichnet im Home-Bildschirm-Modus unter und knapp unter der Statusleiste einen
eigenen Übergang (Systemeffekt am oberen Rand). Eine öffentliche Dokumentation dazu gibt es nicht; bekannt ist ein
WebKit-Fehler zu installierten Web-Apps und der Statusleiste in iOS 26.1 (WebKit-Bug 301994).

**Keine vermutete Korrektur.** Neu ist die **Probe G** im „Vergleich auf der Startseite“ (Mehr › Diagnose ›
Darstellung prüfen › Vergleich auf der Startseite): Sie zeigt den Abstand des Titels zur Oberkante und verschiebt den
ganzen Inhalt vorübergehend 48 Punkte tiefer (nicht gespeichert, „Vergleich beenden“ stellt alles her).

- Wirkt der Titel mit Probe G scharf → Ursache ist die Lage am oberen Rand; dann wird der obere Abstand dauerhaft
  angepasst.
- Wirkt er weiterhin weich → die Lage ist ausgeschlossen; dann entscheiden die Zeilen B–E (Schriftstärke, Ebene,
  Glättung).

## 2.45: Ergebnis der Probe G und dauerhafte Lösung ohne Verschieben der App

**Befund des Gründers auf dem echten iPhone (15.12.2026):**
- Ohne Probe G steht der Titel 16 Punkte unter der Oberkante und wirkt unscharf.
- Mit Probe G (48 Punkte tiefer) wirkt er scharf.

Damit ist die **Lage am oberen Rand** als Ursache bestätigt. Schriftstärke oder Glättung sind es nicht, deshalb ist eine
Änderung des Schriftgewichts keine Lösung.

**Warum der Randstreifen aus 2.43 nie wirkte:**
- Seine Höhe war `env(safe-area-inset-top) + 4px`, aber nur, wenn ein oberer Sicherheitsbereich vorhanden war.
- In der Home-Bildschirm-App mit `apple-mobile-web-app-status-bar-style: default` meldet iOS den Sicherheitsbereich
  als 0. Der Streifen hatte also die Höhe 0.
- Dass der Titel bei genau 16 Punkten steht (dem normalen Seitenrand), bestätigt das.

**Lösung (2.45):**
- Neues echtes, festes und deckendes Element `#kopfrand` (erstes Element im `body`, Hintergrund wie die Seite,
  Ebene 10).
- Höhe `max(12px, Sicherheitsbereich + Rand)`, also auch ohne Sicherheitsbereich mindestens 12 Punkte.
- Der Inhalt wird **nicht** verschoben: Der Titel bleibt an seiner Stelle. Gescrollte Inhalte laufen unter dem Streifen
  hindurch statt unter der Systemkante.
- Haftende Kopfzeilen (Chat) beginnen unter dem Streifen. Für Sprungmarken gilt `scroll-padding-top`.

**Arbeitshypothese zur Wirkung:**
- iOS 26 legt im Home-Bildschirm-Modus eine Unschärfe auf den obersten Randbereich, wenn dort kein festes, deckendes
  Element liegt.
- Liegt dort ein solches Element, gilt der Effekt diesem Element und nicht dem Text.
- Öffentlich dokumentiert ist das nicht. Automatisch geprüft ist nur, dass der Streifen vorhanden, deckend und
  12 Punkte hoch ist, dass er ganz oben liegt und dass der Titel darunter beginnt.

**Was auf dem Gerät zu prüfen bleibt:**
- Ohne Probe G sollte der Titel jetzt scharf sein.
- Falls nicht, zeigt Mehr › Diagnose › Darstellung die Zeile „Randstreifen oben: … px“ zur Kontrolle.

## 2.45: Home-Bildschirm-Symbol (altes grünes V)

Geprüft:
- `apple-touch-icon` (180 px) und die Symbole im Manifest (192/512 px) zeigen seit 2.44 das Original-Logo.
- Der Service Worker liefert sie mit jeder neuen Version neu aus.

**iOS übernimmt das Symbol aber nur beim Hinzufügen zum Home-Bildschirm** und aktualisiert es danach nicht, auch nicht
bei neuem Manifest oder Cache. Das liegt nicht an der App und lässt sich aus der Web-App heraus nicht ändern.

Weg ohne Datenverlust:
1. Die alte App **nicht** löschen.
2. In Safari die App-Adresse öffnen und „Teilen › Zum Home-Bildschirm“ wählen.
3. Das neue Symbol einmal mit dem Wiederherstellungscode koppeln (Ende-zu-Ende-Synchronisierung). Daten, Freigaben und
   Verlauf kommen vom Tresor.
4. Erst wenn dort alles vollständig ist, das alte Symbol entfernen. Bis dahin funktionieren beide.

Logo, Testversion und Kunden-App sind unverändert.

## 2.46: Zahl „250“ umgebrochen, Markenprofil-Felder überlappend, Symbol erneut geprüft

**„250“ in „Dir abgenommen“:**

- Ursache: Der Wert (`b`) hatte `overflow-wrap:anywhere` und `min-width:0` neben einer schrumpfenden Beschriftung.
- Lösung: Zahlen sind `b.zahl` (nie umbrechen, `flex:none`); die Beschriftung `span.lbl` darf umbrechen.
- Neue automatische Prüfung `zahlenUndFelder` in `tests/layout.spec.mjs`, mit Gegenprobe: Sie meldet jede umgebrochene
  Zahl in Kennzahlzeilen und jedes überlappende Eingabefeld.

**Uhrzeit / Reels pro Monat:**

- Ursache: Native Datums- und Uhrzeitfelder von iOS Safari haben eine eigene Mindestbreite und sprengen das Raster.
- Lösung: `appearance:none`, `min-width:0`, `max-width:100%`, Mindesthöhe 46 px. Unter 480 px Breite stehen die Felder
  untereinander (`.bp2`). Gilt auch für Datum und Uhrzeit im Beitrag.

**Symbol (15.12.2026 erneut geprüft):**

- Die ausgelieferten Dateien auf GitHub Pages sind byteweise identisch mit dem Repository.
- Geprüft wurden `icon-180.png`, `icon-167.png`, `icon-192.png`, `icon-512.png`, `favicon.png` und
  `manifest.webmanifest`.
- Pfade in `index.html` und Manifest sind korrekt, und der Service Worker speichert die Symbole versioniert.
- Das alte weiße V auf Grün kommt deshalb nicht aus der Auslieferung. iOS übernimmt das Symbol einmalig beim „Zum
  Home-Bildschirm“ und aktualisiert es danach nicht.
- Eine automatische Neuinstallation gibt es nicht und wird nicht versucht. Der Weg ohne Datenverlust ist unverändert
  (Abschnitt 2.45 oben).
- Das Symbol der Testversion bleibt unverändert und wird beim Bau per Prüfsumme kontrolliert.
