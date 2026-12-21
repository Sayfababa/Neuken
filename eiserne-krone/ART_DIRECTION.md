# ART_DIRECTION

## Stil
Realistische Dark-Medieval-Ästhetik: schwarzes Eisen, gealtertes Gold, Bronze, Blutrot, dunkles Leder, Pergament,
Nebel, Kerzenlicht. Keine Neonfarben, keine Comic-Optik, keine Emoji-Symbole, keine Dashboard-Optik. Lesbarkeit hat Vorrang.

## Palette (CSS-Variablen in `styles/main.css`)
Background #10100E · Iron #1C1B18 · Dark Metal #292720 · Antique Gold #B89A5A · Bright Gold #D4BA7D · Parchment #D8C6A0 ·
Blood Red #742C2C · Dark Green #35452F · Muted Blue #3C4B59 · Text #E5D6B8 · Text sekundär #9C917D.

## Schrift
Cinzel 700 (Titel, Navigation) und EB Garamond 400/600/Kursiv (Text), lokal über @fontsource eingebunden (SIL Open Font
License), damit das Spiel offline funktioniert. Fließtext 16 px (Einstellung „Größere Schrift“: 18,5 px).

## Tatsächlicher Asset-Stand (ehrlich)
- **Keine** Designbilder vorhanden: Ein `reference/`-Ordner (designbild-reich.png, designbild-dynastie.png) existiert im
  Repository nicht. Sobald er geliefert wird, wird die Oberfläche daran ausgerichtet.
- Alle Grafiken sind **vorläufige, eigene, prozedurale Zeichnungen** (Code, keine Bilddateien):
  Titelbild (SVG, Burg im Nebel), Geländesymbole, Siedlungen, Gebäudemarken, Armeeschilde (Canvas),
  10 Wappenfiguren (SVG-Pfade), Ressourcen- und Navigationssymbole (SVG), **Porträts als schlichte Platzhalter-Büsten**
  (Haar-/Hautton aus der Charakter-ID, Bart, Krone, Kleidung in Reichsfarbe, Graustufen für Verstorbene).
- **Fehlen** (Phase 7): gemalte Terrain-Kacheln, Herrscherporträts, Burg-/Stadtillustrationen, Ereignisillustrationen,
  hochwertige UI-Rahmen/Texturen, Audio.

## Umsetzung 0.3.0
- Texturen als SVG-Rauschfilter in CSS (Leder, Korn, Pergamentflecken), Rahmen per `border-image` (Eisenband, Goldlinie,
  Rautennieten), Knöpfe als genietete Metallplatten, Hauptaktion als Wachssiegel.
- Text in Briefen, Ereignissen, Kanzler und Hinweisen: dunkle Tinte auf Pergament (bessere Lesbarkeit, mittelalterlich).
- Karte: gemalte Geländeebene mit weichen Übergängen und Papierkorn, Küsten, Nebelwolken, Vignette.
- Federzeichnungen je Ereigniskategorie (`ui/vignettes.ts`), Porträt des Kanzlers, Bildsymbole für Gebäude und Truppen.

## Umsetzung 0.6.0 (Rückmeldung: „zu hell, zu fröhlich, nicht düster und ernst genug“)
- Alle gemalten Bilder werden in `tools/slice_assets.py` (`GRADE`) farblich bearbeitet: Gelände Sättigung 50 %,
  Helligkeit 66 %, Kontrast +12 %; Siedlungen/Gebäude 60 %/76 %; Einheiten, Wappen, Symbole, Porträts milder; Pergament
  und Goldknöpfe deutlich gedämpft; Schatten leicht kalt. Kein Laufzeitaufwand auf dem Gerät.
- Palette gedämpft: Gold #977A45/#BBA06A, Text #D3C6AA, Blutrot #6A1F1A, Pergament #A8926C; Pergament mit dunklem
  Randverlauf; Tinte fast schwarz, Überschriften dunkles Blutrot; Erfolgsgrün und Warnrot entsättigt.
- Karte: stärkere Vignette, gedämpfte Reichsgrenzen, schwächere Reichsfärbung, Ortsnamen in Knochenfarbe.
- Stadtmauern werden um den Verwaltungssitz gezeichnet (Palisade, Steinmauer mit Ecktürmen, Festungsmauer mit Turmdächern).

## Umsetzung 0.6.1 (Wunsch: „schwarz, normales Fenster, ohne Papier-Optik, alles clean“)
- Keine Pergament-, Leder- oder Metalltexturen mehr in der Oberfläche: Fenster, Dialoge, Kanzler, Hinweise und Karten sind
  schlichte schwarze Flächen (#131210) mit feinem Rand (#2C2822/#3B352B) und runden Ecken; Text hell, Überschriften gedämpftes Gold.
- Knöpfe flach (dunkel, Gold für Auswahl, Rot für Hauptaktion); Wachssiegel und Federzeichnungen in Dialogen ausgeblendet.
- Gemalte Bilder (Karte, Gebäude, Truppen, Porträts, Wappen, Titelbild) bleiben. Umsetzung als letzter Block in `styles/main.css`.

## Regeln für künftige Assets
Nur eigene oder korrekt lizenzierte Werke, Lizenz hier dokumentieren. Bilder als PNG/WebP/JPEG, Audio als MP3/WAV.
Sprite-Atlanten für Karte, Porträts in einheitlichem Format. Animationen optional und ohne Einfluss auf die Spiellogik.
