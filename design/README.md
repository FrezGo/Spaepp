# Späpp Design (Material 3 Expressive)

Entwurf mit klickbaren Screens: https://claude.ai/artifact/FUVcwseqQKm6MwJSDGzWtd
Tokens für den Code: [`theme.js`](theme.js)

## Grundidee

Späpp hält sich an Material 3 Expressive (Google Sans Flex, gerundete Formen,
Federbewegungen, gruppierte Listen, schwebende Werkzeugleiste) und gibt dem
Ganzen eine eigene Farbe: Spinatgrün trägt die App, Angebotsgelb erscheint nur
dort, wo es ums Sparen geht, wie das Angebotsschild am Supermarktregal.

## Regeln für die App

- **Eine laute Stelle pro Screen.** Auf dem Vergleich ist das der grüne Keks mit
  dem Gesamtpreis des günstigsten Markts. Sonst bleibt alles ruhig.
- **Formen haben eine Bedeutung.** Keks = Bestpreis, Stern = Rabatt am Artikel,
  Klee/Keks/Kreis = Avatare der Mitglieder einer Liste. Nicht als Deko verwenden.
- **Listen sind Gruppen.** Einträge mit 3 px Abstand, außen 24 px rund, innen 6 px
  (`segmentRadius()` in `theme.js`).
- **Gelb nur fürs Sparen.** Rabatt-Sterne, "x € günstiger als …", der
  Vergleichen-Button.
- **Preisquelle immer zeigen.** Jeder Preis bekommt einen Chip: Angebot (gelb),
  Onlineshop (salbei), Eintrag aus der Gruppe (blau), Open Prices (weiß mit Rand),
  dazu das Alter.
- **Bewegung über Federn** (`springs` in `theme.js`). Räumliches darf
  nachschwingen, Farbe und Transparenz nicht. "Bewegung reduzieren" im System
  wird respektiert.
- **Barrierefreiheit:** Tippflächen mindestens 48 px, Text mindestens 4,5:1
  Kontrast, Icon-Buttons mit Beschriftung für Screenreader.

## Screens im Entwurf

1. Einkaufsliste: großer Titel, Standort-Chip, wellige Fortschrittsanzeige,
   gruppierte Liste, schwebende Werkzeugleiste plus gelber Vergleichen-Button.
2. Günstigster Markt: Keks mit Summe, Ersparnis, Button-Gruppe, weitere Märkte
   nach Preis (Märkte mit fehlenden Artikeln am Ende).
3. Preise im Markt: Summe, jeder Artikel mit Preisquelle und Alter.
