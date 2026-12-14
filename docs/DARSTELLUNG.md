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
