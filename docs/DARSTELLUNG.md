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
