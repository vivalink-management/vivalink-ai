# Instagram-Anbindung: nur Statistiken lesen (optional)

**Stand 03.12.2026, angepasst an die Sicherheits- und Autonomierichtlinie** (`docs/RICHTLINIE-AUTONOMIE.md`).
**Zurückgestellt (Entscheidung des Gründers 03.12.2026):** Auf eine direkte Meta-Anbindung wird vorerst vollständig verzichtet. Sie wird **weder eingerichtet noch weiterentwickelt**; dieses Dokument hält nur die Möglichkeit einer späteren, regelkonformen und ausschließlich lesenden Statistikanbindung fest. Statistiken tragen Sie bei Bedarf selbst im Studio ein.
Ohne Zugriff auf Ihren Instagram-Account bereitet die Management AI weiterhin vor: Beitragsideen, Texte, Bilder, Veröffentlichungspläne und strategische Empfehlungen. Freigabe und Veröffentlichung erfolgen **ausschließlich durch Sie** (ab 2.24.0 auch keine automatische Freigabe mehr).

## Grundsatz
- **Sie veröffentlichen selbst** (Beiträge, Reels, Storys) in der Instagram-App. Die Management AI bereitet Bild, Text, Hashtags und Plan vor; im Studio vermerken Sie danach „veröffentlicht“.
- Die App **veröffentlicht nie**, beantwortet keine Kommentare oder Direktnachrichten, folgt niemandem und liked nichts. Das gilt auf jeder Autonomiestufe und ist technisch gesperrt (Tests: `tests/richtlinie.spec.mjs`).
- Der frühere, vorbereitete Veröffentlichungsweg (Container, `media_publish`) ist **entfernt**.

## Wozu die Anbindung noch dient
- Nur **Statistiken** je Beitrag lesen: Reichweite, Likes, Kommentare (Anzahl), Speicherungen, Teilen, Aufrufe. Fehlende Werte bleiben leer und werden nie geschätzt.
- Sie fließen in die vorhandene Auswertung (`metrics`) und die Lernlogik (`learn`).
- **Verzichtbar:** Die Werte lassen sich weiterhin im Studio von Hand eintragen. Die Anbindung spart nur diese Eingabe.

## Rechte (geringstmöglich)
| angefordert | nicht angefordert (dauerhaft) |
|---|---|
| `instagram_business_basic` (Profil, Beitragsliste) | `instagram_business_content_publish` (Veröffentlichen) |
| `instagram_business_manage_insights` (Statistiken) | `instagram_business_manage_comments` (Kommentare) |
| | `instagram_business_manage_messages` (Direktnachrichten) |

Ein Zugang mit mehr Rechten wird vom Agenten abgelehnt (`pruefeInstagramRechte`).

## Voraussetzungen (Meta, kostenlos)
- Instagram-**Business**-Konto.
- Anmeldeweg **Instagram API mit Instagram-Login** (ohne Facebook-Seite).
- Meta-Entwickler-App im **Entwicklungsmodus**, Ihr Konto als Tester; für das eigene Konto ist keine App-Prüfung nötig (vor der Einrichtung erneut prüfen).
- Zugangs-Token (ca. 60 Tage, erneuerbar) nur als geschütztes Worker-Secret, nie in der App oder im Repository.

## Vor der Einrichtung (Pflicht nach der Richtlinie)
1. Claude prüft die **aktuellen** Meta-Plattformbedingungen, die Instagram-Nutzungsbedingungen und die technischen Anforderungen der API (Version, Rechte, Grenzen) und hält das Ergebnis mit Datum fest.
2. Bei unklarer Lage oder Sperrrisiko bleibt die Anbindung aus; die Statistiken werden dann weiter von Hand eingetragen.
3. Abfragen nur über die offizielle API, mit wenigen Anfragen pro Tag (weit unter den Grenzen), keine Browser-Automatisierung, kein Scraping.

## Ihre Schritte (nur nach Ihrer Entscheidung)
Siehe `docs/EINRICHTUNG-EXTERN.md`, Abschnitt 3.
