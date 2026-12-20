# ART_PROMPTS – Sprite-Sheet-Prompts für EISERNE KRONE

Prompts für Bildgeneratoren (Midjourney, ChatGPT/DALL·E, Stable Diffusion, Leonardo …). Englisch, weil die Generatoren
damit verlässlicher arbeiten. Jeder Prompt enthält denselben Stil-Block, damit alle Bilder zusammenpassen.

## Regeln für brauchbare Ergebnisse
- **Ein Blatt pro Prompt**, quadratisch 2048 × 2048 (bzw. das angegebene Format). Lieber mehrmals erzeugen und das beste nehmen.
- **Hintergrund:** transparent, falls der Generator es kann; sonst einfarbig **#FF00FF (Magenta)** – nie Verläufe oder Szenen.
- **Abstand:** Jedes Motiv mittig in seiner Zelle, rundherum mindestens 8 % leerer Rand, nichts berührt Nachbarzellen.
- **Kein Text, keine Buchstaben, keine Wasserzeichen** in den Bildern (Schrift setzt das Spiel selbst).
- Bildgeneratoren treffen Raster nicht immer exakt: Das ist in Ordnung – ich schneide die Motive aus und richte sie aus.
- Nur eigene bzw. nach den Nutzungsbedingungen des Generators frei nutzbare Bilder; keine Vorlagen bekannter Spiele.
- Bilder einfach im Chat hochladen; ich schneide, benenne (`assets/<ordner>/<name>.png`) und baue sie ein.

## Gemeinsamer Stil-Block (in jedem Prompt enthalten)
> dark medieval grand strategy game art, grim and realistic, painterly hand-painted texture like an old oil painting
> on aged parchment, muted desaturated palette of black iron #1C1B18, aged gold #B89A5A, antique bronze, blood red
> #742C2C, dark leather brown, weathered parchment #D8C6A0, moss green #35452F, slate blue #3C4B59, soft candlelit
> light from the upper left, subtle grain, high detail, consistent style across all items, no text, no letters,
> no watermark, no cartoon, no anime, no neon, no bright saturated colors, no modern elements

Die vollständigen Prompts stehen unten (01–11) und in der Chat-Antwort vom 20.12.2026.

## 01 Gelände-Sechsecke (Karte) – 2048 × 2048, Raster 4 × 4
Spitze Sechsecke (Spitze oben und unten), Seitenverhältnis Breite : Höhe = 0,866 : 1, Draufsicht leicht schräg.
Reihenfolge: Grasland, Ackerland, Wald, Dunkelwald / Hügel, Gebirge, Hochgebirge, Sumpf / Schnee, Ödland, Grasland mit
Fluss, Ackerland mit Fluss / Küste Sand, See, Meer tief, Meer flach. Ziel: `assets/terrain/<gelände>.png`.

## 02 Siedlungen und Burgen – 2048 × 1024, Raster 4 × 2
Weiler, Dorf, Kleinstadt, Stadt / Hauptstadt-Burg, Grenzfeste, Burgruine (geplündert), belagerte Burg mit Rauch.
Ziel: `assets/settlements/`.

## 03 Gebäude auf der Karte – 2048 × 1024, Raster 4 × 2
Bauernhof, Holzfällerlager, Steinbruch, Eisenmine / Fischerei, Markt, Kaserne, Amtshaus. Ziel: `assets/buildings/`.

## 04 Heere und Truppen – 2048 × 1024, Raster 4 × 2
Bauernmiliz, Speerträger, Bogenschützen, Leichte Reiter / Heerlager mit Banner, Marschkolonne, Schlachtgetümmel,
Belagerungslager. Ziel: `assets/units/`.

## 05 Symbole – 2048 × 2048, Raster 4 × 4
Gold, Nahrung, Holz, Stein, Eisen, Prestige, Stabilität, Bevölkerung, Sanduhr, Krone, gekreuzte Schwerter, Schriftrolle,
Wappenschild, Burg, Waage, Totenschädel. Ziel: `assets/icons/`.

## 06 Oberflächen-Bausatz – 2048 × 2048, freie Anordnung
9-Slice-Rahmen, Knopf (normal/gedrückt/gold), Wachssiegel, Pergamentbogen, Trennornament, Lederfläche, Eisenplatte.
Ziel: `assets/ui/`.

## 07 Wappen – 2048 × 1024, Raster 5 × 2
Rabe/dunkelrot, drei Tannen/dunkelgrün, Distel/altgold, Wolf/eisblau, Schiff/silberblau, Flamme/dunkelgrau,
Weizenähre/gelbgold, Adler/violett, Eule/schwarzgrün, Bär/anthrazit. Ziel: `assets/heraldry/`.

## 08 Porträts – 2048 × 2048, Raster 4 × 4 (Brustbilder 3:4)
Ziel: `assets/portraits/` (das Spiel wählt passend nach Geschlecht, Alter, Rolle).

## 09 Ereignis-Illustrationen – einzeln, 1600 × 640 (5:2)
Schlechte Ernte, Kaufmann, Hunger, Bittschrift, Reiche Ernte, Hauptmann, Flüchtlinge, Geschwisteranspruch, Erbfolge,
Friedensangebot, Schlacht, Hochzeit, Thronbesteigung, Begräbnis. Ziel: `assets/events/`.

## 10 Titelbild – 1290 × 2796 (Hochformat iPhone)
Burg auf Berg im Nebel, oberes Drittel ruhig für den Schriftzug. Ziel: `assets/backgrounds/title.png`.

## 11 Kartenrand und Kanzler – Einzelbilder
Kartenrahmen-Ecken, Kompassrose, Kanzler-Porträt. Ziel: `assets/ui/`, `assets/portraits/chancellor.png`.

## Eingebaut (0.4.0)
Blätter 1–8 und 10 liegen in `art-src/`, `python3 tools/slice_assets.py` erzeugt daraus `public/assets/` (96 WebP, ca. 2 MB).
Ereignisbilder (Prompt 9) fehlen noch.
